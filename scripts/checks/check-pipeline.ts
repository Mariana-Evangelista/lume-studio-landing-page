import { access, readFile } from "node:fs/promises";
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
  integrations?: { sanity?: { publicContent?: string } | null } | null;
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
  }

  if (!(await exists(deployPath))) {
    errors.push(".github/workflows/deploy.yml is missing.");
  } else {
    checked.push(".github/workflows/deploy.yml");
    const deploy = await readFile(deployPath, "utf8");
    const requirements: Array<[RegExp, string]> = [
      [/repository_dispatch/i, "deploy.yml must trigger on repository_dispatch."],
      [/sanity-publish/i, "deploy.yml must listen to the sanity-publish dispatch type."],
      [/concurrency/i, "deploy.yml must configure concurrency."],
      [/cancel-in-progress:\s*true/i, "deploy.yml must cancel superseded runs."],
      [/vercel pull[^\n]*--environment=production/i, "deploy.yml must pull the production environment."],
      [/vercel build[^\n]*--prod/i, "deploy.yml must build the production output."],
      [/vercel deploy[^\n]*--prebuilt[^\n]*--prod/i, "deploy.yml must deploy the prebuilt output."],
      [/always\(\)/i, "deploy.yml must report status even when a step fails."],
      [/DEPLOY_ENABLED/, "deploy.yml must gate the deploy job with the DEPLOY_ENABLED variable."],
      [/vars\.DEPLOY_ENABLED/, "deploy.yml must read the DEPLOY_ENABLED repository variable."],
      [/exit\s+1/i, "deploy.yml must fail explicitly when DEPLOY_ENABLED is missing."],
      [/permissions:/i, "deploy.yml must declare explicit permissions."],
      [/contents:\s*read/i, "deploy.yml must use contents: read."],
      [/SANITY_ENV\s*[:=]\s*production/i, "deploy.yml must set SANITY_ENV=production."],
      [/scripts\/deploy\/vercel-headers/i, "deploy.yml must mirror the public headers into the host config."],
    ];
    for (const [pattern, message] of requirements) {
      if (!pattern.test(deploy)) errors.push(message);
    }
    if (branch && !deploy.includes(branch)) {
      errors.push(`deploy.yml must trigger for the production branch "${branch}".`);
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
    for (const route of ["publish.ts", "status.ts"]) {
      const path = join(root, "src", "pages", "api", "sanity", route);
      if (!(await exists(path))) {
        errors.push(`src/pages/api/sanity/${route} is missing.`);
      } else {
        checked.push(`src/pages/api/sanity/${route}`);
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
