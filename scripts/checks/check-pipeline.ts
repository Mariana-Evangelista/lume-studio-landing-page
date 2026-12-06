import { access, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type PipelineResult =
  | { success: true; skipped: true; reason: string }
  | { success: true; skipped: false; checked: string[] }
  | { success: false; skipped: false; errors: string[] };

type PageSpecLike = {
  deployment?: {
    pipeline?: string;
    productionBranch?: string;
  } | null;
  integrations?: {
    sanity?: { publicContent?: string; publish?: { mode?: string } | null } | null;
  } | null;
};

type PipelineOptions = { root?: string };

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

const REQUIRED_HEADERS = [
  "Strict-Transport-Security",
  "X-Content-Type-Options",
  "Referrer-Policy",
  "Permissions-Policy",
  "X-Frame-Options",
];

const PUBLIC_PAGE_PATTERN = /\.(astro|ts|tsx|js|mjs)$/;
const PUBLISHED_READER_PATTERN = /resolveSiteContent\s*\(/;

async function publicPagesReadingPublished(root: string): Promise<string[]> {
  const pagesRoot = join(root, "src", "pages");
  if (!(await exists(pagesRoot))) return [];

  const files: string[] = [];

  async function walk(directory: string): Promise<void> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
        continue;
      }
      if (PUBLIC_PAGE_PATTERN.test(entry.name)) files.push(path);
    }
  }

  await walk(pagesRoot);

  const readers: string[] = [];
  for (const file of files) {
    const relative = file.slice(root.length + 1).replaceAll("\\", "/");
    if (relative.startsWith("src/pages/preview/") || relative.startsWith("src/pages/admin/")) {
      continue;
    }
    if (PUBLISHED_READER_PATTERN.test(await readFile(file, "utf8"))) readers.push(relative);
  }

  return readers;
}

export async function checkPipeline(options: PipelineOptions = {}): Promise<PipelineResult> {
  const root = resolve(options.root ?? process.cwd());
  let spec: PageSpecLike;

  try {
    spec = JSON.parse(await readFile(join(root, "page-spec.json"), "utf8")) as PageSpecLike;
  } catch {
    return { success: true, skipped: true, reason: "No page-spec.json to validate." };
  }

  if (spec.deployment?.pipeline !== "github-actions") {
    return { success: true, skipped: true, reason: "deployment.pipeline is not github-actions." };
  }

  const errors: string[] = [];
  const checked: string[] = [];
  const branch = spec.deployment.productionBranch;
  const ciPath = join(root, ".github", "workflows", "ci.yml");
  const deployPath = join(root, ".github", "workflows", "deploy.yml");
  const vercelPath = join(root, "vercel.json");

  if (!branch) errors.push("deployment.productionBranch is required.");

  if (!(await exists(ciPath))) {
    errors.push(".github/workflows/ci.yml is missing.");
  } else {
    checked.push(".github/workflows/ci.yml");
    const ci = await readFile(ciPath, "utf8");
    if (!/npm run (lint|test:unit|check:)/.test(ci)) {
      errors.push("ci.yml must run the product gates.");
    }
    if (!/workflow_dispatch/i.test(ci)) {
      errors.push("ci.yml must support manual dispatch.");
    }
    if (branch) {
      const escaped = branch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const push = new RegExp(`push:\\s*\\n\\s+branches:\\s*\\[\\s*${escaped}\\s*\\]`, "m");
      const pull = new RegExp(
        `pull_request:\\s*\\n\\s+branches:\\s*\\[\\s*${escaped}\\s*\\]`,
        "m",
      );
      if (!push.test(ci)) {
        errors.push(`ci.yml must trigger on push only for the production branch "${branch}".`);
      }
      if (!pull.test(ci)) {
        errors.push(
          `ci.yml must trigger on pull_request only for the production branch "${branch}".`,
        );
      }
    }
  }

  if (!(await exists(deployPath))) {
    errors.push(".github/workflows/deploy.yml is missing.");
  } else {
    checked.push(".github/workflows/deploy.yml");
    const deploy = await readFile(deployPath, "utf8");
    const sanity = Boolean(spec.integrations?.sanity);
    const autoPublish = sanity && spec.integrations?.sanity?.publish?.mode === "auto";
    const requirements: Array<[RegExp, string]> = [
      [/concurrency/i, "deploy.yml must configure concurrency."],
      [
        /cancel-in-progress:\s*false/i,
        "deploy.yml must queue deploy runs instead of cancelling them.",
      ],
      [
        /vercel pull[^\n]*--environment=production/i,
        "deploy.yml must pull the production environment.",
      ],
      [/vercel build[^\n]*--prod/i, "deploy.yml must build the production output."],
      [/vercel deploy[^\n]*--prebuilt/i, "deploy.yml must deploy the prebuilt output."],
      [/vercel promote/i, "deploy.yml must promote the preview deployment after smoke."],
      [
        /inspect[^\n]*--wait/i,
        "deploy.yml must wait for the deployment with vercel inspect --wait.",
      ],
      [/--json/i, "deploy.yml must capture the deployment URL and id."],
      [/curl\s+-f/i, "deploy.yml must smoke-test the URL."],
      [/deploymentId/, "deploy.yml must report the deployment id."],
      [/environment:\s*production/i, "deploy.yml must run under the production environment."],
      [/upload-artifact/i, "deploy.yml must upload failure artifacts."],
      [/playwright install/i, "deploy.yml must install Playwright browsers."],
      [/npm ci/i, "deploy.yml must install dependencies with npm ci."],
      [/cache:\s*npm/i, "deploy.yml must cache npm."],
      [/timeout-minutes/i, "deploy.yml must set job or step timeouts."],
      [/always\(\)/i, "deploy.yml must report status even when a step fails."],
      [/DEPLOY_ENABLED/, "deploy.yml must gate the deploy job with the DEPLOY_ENABLED variable."],
      [/vars\.DEPLOY_ENABLED/, "deploy.yml must read the DEPLOY_ENABLED repository variable."],
      [/workflow_dispatch/i, "deploy.yml must support manual dispatch."],
      [
        /needs\.switch\.outputs\.enabled/i,
        "deploy.yml must run the deploy job only when the deploy switch is enabled.",
      ],
      [/permissions:/i, "deploy.yml must declare explicit permissions."],
      [
        /scripts\/deploy\/vercel-headers/i,
        "deploy.yml must mirror the public headers into the host config.",
      ],
    ];
    if (autoPublish) {
      requirements.push(
        [
          /repository_dispatch/i,
          "auto publish requires deploy.yml to trigger on repository_dispatch.",
        ],
        [/sanity-publish/i, "auto publish requires the sanity-publish dispatch type."],
        [
          /sanity:content:pull[^\n]*--strict/i,
          "auto publish requires sanity:content:pull --strict.",
        ],
        [/DEPLOY_BOT_TOKEN/, "auto publish requires DEPLOY_BOT_TOKEN for the bot commit."],
        [/contents:\s*write/i, "auto publish requires contents: write for the bot commit."],
        [
          /npm run sanity:deploy:status/i,
          "auto publish requires the product deploy status command.",
        ],
        [
          /--status\s+disabled/,
          "auto publish requires deploy.yml to record a disabled deploymentStatus when the switch is off.",
        ],
      );
    }
    if (sanity) {
      requirements.push([
        /SANITY_ENV\s*[:=]\s*production/i,
        "deploy.yml must set SANITY_ENV=production.",
      ]);
    }
    for (const [pattern, message] of requirements) {
      if (!pattern.test(deploy)) errors.push(message);
    }
    if (/^\s*push:/m.test(deploy)) {
      errors.push("deploy.yml must not trigger on push; production deploys run only on dispatch.");
    }
    if (spec.integrations?.sanity && !/sanity:media:check/.test(deploy)) {
      errors.push(
        "deploy.yml must run sanity:media:check before the build when Sanity is enabled.",
      );
    }
    if (/npm run sanity:media(?!:)/.test(deploy)) {
      errors.push("deploy.yml must not run the sanity:media promotion.");
    }
    if (autoPublish && /npx tsx src\/sanity\/cli\/deploy-status\.ts/.test(deploy)) {
      errors.push("deploy.yml must call sanity:deploy:status instead of the CLI file directly.");
    }
    if (!spec.integrations?.sanity && /sanity:/.test(deploy)) {
      errors.push("deploy.yml must not run a sanity:* command without integrations.sanity.");
    }
    if (/npm run build/.test(deploy)) {
      errors.push("deploy.yml must not run a second npm build; reuse the vercel build output.");
    }
    if (!/npm run test:unit/.test(deploy)) {
      errors.push("deploy.yml must run npm run test:unit before the build.");
    }
    if (!/npm run test:integration/.test(deploy)) {
      errors.push("deploy.yml must run npm run test:integration before the build.");
    }
    if (!(await exists(join(root, "scripts", "deploy", "vercel-headers.mjs")))) {
      errors.push("scripts/deploy/vercel-headers.mjs is missing.");
    }
  }

  if (!(await exists(vercelPath))) {
    errors.push("vercel.json is missing.");
  } else {
    checked.push("vercel.json");
    try {
      const vercel = JSON.parse(await readFile(vercelPath, "utf8")) as {
        git?: { deploymentEnabled?: Record<string, boolean> };
        headers?: Array<{ headers?: Array<{ key?: string }> }>;
      };
      if (branch && vercel.git?.deploymentEnabled?.[branch] !== false) {
        errors.push(`vercel.json must disable automatic deployments for "${branch}".`);
      }
      const headerKeys = new Set(
        (vercel.headers ?? []).flatMap((entry) =>
          (entry.headers ?? []).map((header) => header.key ?? ""),
        ),
      );
      for (const header of REQUIRED_HEADERS) {
        if (!headerKeys.has(header)) errors.push(`vercel.json headers are missing ${header}.`);
      }
    } catch {
      errors.push("vercel.json is not valid JSON.");
    }
  }

  if (spec.integrations?.sanity) {
    const autoPublish = spec.integrations.sanity.publish?.mode === "auto";
    if (autoPublish) {
      for (const route of ["publish.ts", "status.ts"]) {
        const path = join(root, "src", "pages", "api", "sanity", route);
        if (!(await exists(path))) {
          errors.push(`src/pages/api/sanity/${route} is missing.`);
        } else {
          checked.push(`src/pages/api/sanity/${route}`);
        }
      }

      const publishSource = await readFile(
        join(root, "src", "pages", "api", "sanity", "publish.ts"),
        "utf8",
      ).catch(() => "");
      if (publishSource && !/_rev/.test(publishSource)) {
        errors.push(
          "src/pages/api/sanity/publish.ts must deduplicate publishes by the document _rev.",
        );
      }

      const statusSource = await readFile(
        join(root, "src", "pages", "api", "sanity", "status.ts"),
        "utf8",
      ).catch(() => "");
      if (statusSource && !/deployedRev/.test(statusSource)) {
        errors.push("src/pages/api/sanity/status.ts must record the deployed revision.");
      }
    }

    if (spec.integrations.sanity.publicContent === "published") {
      const readers = await publicPagesReadingPublished(root);
      if (readers.length === 0) {
        errors.push(
          "publicContent is published, but no public page reads the document through resolveSiteContent().",
        );
      }
    }

    const manifest = await readFile(join(root, "package.json"), "utf8")
      .then((raw) => JSON.parse(raw) as { scripts?: Record<string, string> })
      .catch(() => ({ scripts: {} as Record<string, string> }));
    const scripts = [
      "sanity:seed",
      "sanity:seed:production",
      "sanity:media",
      "sanity:media:check",
      "sanity:copy:pull",
      "sanity:copy:check",
      "sanity:content:pull",
      "sanity:content:check",
      ...(autoPublish ? ["sanity:publish:test", "sanity:deploy:status"] : []),
    ];
    for (const script of scripts) {
      if (!manifest.scripts?.[script]) {
        errors.push(`package.json must expose the ${script} command.`);
      }
    }
  }

  if (errors.length > 0) return { success: false, skipped: false, errors };
  return { success: true, skipped: false, checked };
}

async function main(): Promise<void> {
  const result = await checkPipeline();
  if (result.success) {
    console.warn(
      result.skipped
        ? `Pipeline check skipped: ${result.reason}`
        : `Pipeline check passed: ${result.checked.join(", ")}.`,
    );
    return;
  }

  console.error("Pipeline check failed:");
  for (const error of result.errors) console.error(`  - ${error}`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}
