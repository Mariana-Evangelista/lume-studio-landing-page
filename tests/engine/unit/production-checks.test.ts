import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkEnvironment } from "../../../scripts/checks/check-environment";
import { checkPipeline } from "../../../scripts/checks/check-pipeline";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

async function createRoot(spec: unknown): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "production-checks-"));
  roots.push(root);
  await writeFile(join(root, "page-spec.json"), JSON.stringify(spec));
  return root;
}

const SANITY_SPEC = {
  integrations: {
    sanity: {
      publicContent: "published",
      publish: {
        mode: "auto",
        relayRoute: "/api/sanity/publish",
        statusDocument: "deploymentStatus",
        dev: { mode: "test", runner: "local" },
      },
      datasets: { development: "development", production: "production" },
      preview: { mode: "on-demand", route: "/preview" },
    },
  },
  deployment: { pipeline: "github-actions", productionBranch: "main" },
};

describe("checkEnvironment", () => {
  it("skips when no deployment environment is detected", async () => {
    const root = await createRoot(SANITY_SPEC);
    const result = await checkEnvironment({ root, env: {} });

    expect(result).toMatchObject({ success: true, skipped: true });
  });

  it("fails when production uses the development dataset", async () => {
    const root = await createRoot(SANITY_SPEC);
    const result = await checkEnvironment({
      root,
      env: { VERCEL_ENV: "production", SANITY_DATASET: "development", SANITY_READ_TOKEN: "x" },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("does not match the production dataset");
    }
  });

  it("passes when production matches the configured dataset", async () => {
    const root = await createRoot(SANITY_SPEC);
    const result = await checkEnvironment({
      root,
      env: { VERCEL_ENV: "production", SANITY_DATASET: "production", SANITY_READ_TOKEN: "x" },
    });

    expect(result).toMatchObject({ success: true, skipped: false, environment: "production" });
  });

  it("requires a read token for a production build", async () => {
    const root = await createRoot(SANITY_SPEC);
    const result = await checkEnvironment({
      root,
      env: { VERCEL_ENV: "production", SANITY_DATASET: "production" },
    });

    expect(result.success).toBe(false);
  });
});

async function createPipelineRoot(overrides: {
  deploy?: string;
  vercel?: unknown;
  withRelay?: boolean;
  branch?: string;
}): Promise<string> {
  const root = await createRoot({
    ...SANITY_SPEC,
    deployment: {
      pipeline: "github-actions",
      productionBranch: overrides.branch ?? "main",
    },
  });

  await mkdir(join(root, ".github", "workflows"), { recursive: true });
  await mkdir(join(root, "scripts", "deploy"), { recursive: true });
  await writeFile(
    join(root, "scripts", "deploy", "vercel-headers.mjs"),
    "// header mirror\n",
  );
  await writeFile(
    join(root, ".github", "workflows", "ci.yml"),
    [
      "on:",
      "  push:",
      "    branches: [main]",
      "  pull_request:",
      "    branches: [main]",
      "  workflow_dispatch:",
      "jobs:",
      "  quality:",
      "    steps:",
      "      - run: npm run check:code-quality",
    ].join("\n"),
  );
  await writeFile(
    join(root, ".github", "workflows", "deploy.yml"),
    overrides.deploy ??
      [
        "on:",
        "  repository_dispatch:",
        "    types: [sanity-publish]",
        "  workflow_dispatch:",
        "concurrency:",
        "  group: production",
        "  cancel-in-progress: false",
        "permissions:",
        "  contents: write",
        "cache: npm",
        "timeout-minutes: 30",
        "env:",
        "  SANITY_ENV: production",
        "  branch: main",
        "jobs:",
        "  switch:",
        "    outputs:",
        "      enabled: ${{ steps.check.outputs.enabled }}",
        "    steps:",
        "      - run: echo ${{ vars.DEPLOY_ENABLED }}",
        '      - run: npm run sanity:deploy:status -- --status disabled --rev "$REV"',
        "  deploy:",
        "    needs: switch",
        "    if: needs.switch.outputs.enabled == 'true'",
        "    environment: production",
        "    steps:",
        "      - run: npm ci",
        "      - run: npm run lint",
        "      - run: npm run typecheck",
        "      - run: npm run test:unit",
        "      - run: npm run test:integration",
        "  - run: npx playwright install --with-deps chromium",
        "  - run: npx vercel pull --yes --environment=production",
        "  - run: npm run sanity:media:check",
        "  - run: npm run sanity:content:pull -- --force --strict",
        "  - run: npx vercel build --prod",
        "  - run: node scripts/deploy/vercel-headers.mjs",
        "  - run: npx vercel deploy --prebuilt --json > deploy.json",
        '  - run: URL=$(node -p "require(\'./deploy.json\').url") && npx vercel inspect --wait "$URL"',
        '  - run: URL=$(node -p "require(\'./deploy.json\').url") && curl -fsS "$URL"',
        '  - run: npx vercel promote "$(node -p "require(\'./deploy.json\').url")"',
        '  - run: npm run sanity:deploy:status -- --status deployed --rev "$REV"',
        "  - run: echo $DEPLOY_BOT_TOKEN",
        "  - run: curl -fsS https://example.com",
        "  - run: echo deploymentId",
        "  - if: always()",
        "  - uses: actions/upload-artifact@v4",
      ].join("\n"),
  );
  await writeFile(
    join(root, "vercel.json"),
    JSON.stringify(
      overrides.vercel ?? {
        git: { deploymentEnabled: { main: false } },
        headers: [
          {
            source: "/(.*)",
            headers: [
              { key: "Strict-Transport-Security", value: "max-age=1" },
              { key: "X-Content-Type-Options", value: "nosniff" },
              { key: "Referrer-Policy", value: "same-origin" },
              { key: "Permissions-Policy", value: "geolocation=()" },
              { key: "X-Frame-Options", value: "DENY" },
            ],
          },
        ],
      },
      null,
      2,
    ),
  );

  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      scripts: {
        "sanity:seed": "node seed.mjs",
        "sanity:seed:production": "node seed.mjs",
        "sanity:media": "node media.mjs",
        "sanity:media:check": "node media-check.mjs",
        "sanity:copy:pull": "node copy-pull.mjs",
        "sanity:copy:check": "node copy-check.mjs",
        "sanity:content:pull": "node content-pull.mjs",
        "sanity:content:check": "node content-check.mjs",
        "sanity:publish:test": "node publish-test.mjs",
        "sanity:deploy:status": "node deploy-status.mjs",
      },
    }),
  );

  if (overrides.withRelay !== false) {
    await mkdir(join(root, "src", "pages", "api", "sanity"), { recursive: true });
    await writeFile(
      join(root, "src", "pages", "api", "sanity", "publish.ts"),
      "const rev = doc._rev;\n",
    );
    await writeFile(
      join(root, "src", "pages", "api", "sanity", "status.ts"),
      "const payload = { deployedRev };\n",
    );
  }

  await mkdir(join(root, "src", "pages"), { recursive: true });
  await writeFile(
    join(root, "src", "pages", "index.astro"),
    '---\nimport { resolveSiteContent } from "../sanity/resolver";\nconst content = await resolveSiteContent();\n---\n',
  );

  return root;
}

describe("checkPipeline", () => {
  it("skips projects without the github-actions pipeline", async () => {
    const root = await createRoot({ deployment: { pipeline: "none" } });
    const result = await checkPipeline({ root });

    expect(result).toMatchObject({ success: true, skipped: true });
  });

  it("passes a complete pipeline", async () => {
    const root = await createPipelineRoot({});
    const result = await checkPipeline({ root });

    expect(result.success).toBe(true);
  });

  it("rejects a deploy workflow that triggers on push", async () => {
    const root = await createPipelineRoot({});
    const deployPath = join(root, ".github", "workflows", "deploy.yml");
    const deploy = await readFile(deployPath, "utf8");
    await writeFile(deployPath, deploy.replace("on:\n", "on:\n  push:\n    branches: [main]\n"));

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("must not trigger on push");
    }
  });

  it("requires a disabled deployment status when auto publish is off", async () => {
    const root = await createPipelineRoot({});
    const deployPath = join(root, ".github", "workflows", "deploy.yml");
    const deploy = await readFile(deployPath, "utf8");
    await writeFile(deployPath, deploy.replace(" --status disabled", ""));

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("disabled deploymentStatus");
    }
  });

  it("rejects a CI workflow that runs on every push", async () => {
    const root = await createPipelineRoot({});
    const ciPath = join(root, ".github", "workflows", "ci.yml");
    const ci = await readFile(ciPath, "utf8");
    await writeFile(ciPath, ci.replace("  push:\n    branches: [main]", "  push:"));

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("push only for the production branch");
    }
  });

  it("rejects a CI workflow without a pull request branch filter", async () => {
    const root = await createPipelineRoot({});
    const ciPath = join(root, ".github", "workflows", "ci.yml");
    const ci = await readFile(ciPath, "utf8");
    await writeFile(ciPath, ci.replace("  pull_request:\n    branches: [main]", "  pull_request:"));

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain(
        "pull_request only for the production branch",
      );
    }
  });

  it("rejects a deploy workflow without the unit and integration gates", async () => {
    const root = await createPipelineRoot({});
    const deployPath = join(root, ".github", "workflows", "deploy.yml");
    const deploy = await readFile(deployPath, "utf8");
    await writeFile(
      deployPath,
      deploy.replace("  - run: npm run test:unit\n", "").replace("  - run: npm run test:integration\n", ""),
    );

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("npm run test:unit");
      expect(result.errors.join(" ")).toContain("npm run test:integration");
    }
  });

  it("fails when the header mirror script is missing", async () => {
    const root = await createPipelineRoot({});
    await rm(join(root, "scripts", "deploy", "vercel-headers.mjs"), { force: true });

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("scripts/deploy/vercel-headers.mjs is missing");
    }
  });

  it("fails when production auto-deploy is still enabled", async () => {
    const root = await createPipelineRoot({
      vercel: {
        git: { deploymentEnabled: {} },
        headers: [],
      },
    });
    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("disable automatic deployments");
    }
  });

  it("fails when the deploy workflow misses concurrency", async () => {
    const root = await createPipelineRoot({
      deploy:
        "on:\n  repository_dispatch:\n    types: [sanity-publish]\nsteps:\n  - run: npx vercel pull --yes --environment=production\n  - run: npx vercel build --prod\n  - run: npx vercel deploy --prebuilt --prod\n  - if: always()",
    });
    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
  });

  it("fails when a published project does not read the document", async () => {
    const root = await createPipelineRoot({});
    await rm(join(root, "src", "pages", "index.astro"), { force: true });

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("publicContent is published");
    }
  });

  it("fails when the relay does not deduplicate by revision", async () => {
    const root = await createPipelineRoot({});
    await writeFile(join(root, "src", "pages", "api", "sanity", "publish.ts"), "export {};\n");

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("_rev");
    }
  });

  it("fails when the relay routes are missing", async () => {
    const root = await createPipelineRoot({ withRelay: false });
    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("src/pages/api/sanity/publish.ts");
    }
  });

  it("requires the product deploy status command", async () => {
    const root = await createPipelineRoot({});
    const deployPath = join(root, ".github", "workflows", "deploy.yml");
    const deploy = await readFile(deployPath, "utf8");
    await writeFile(deployPath, deploy.replaceAll("npm run sanity:deploy:status", "echo status"));

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("product deploy status command");
    }
  });

  it("rejects calling the deploy status CLI file directly", async () => {
    const root = await createPipelineRoot({});
    const deployPath = join(root, ".github", "workflows", "deploy.yml");
    const deploy = await readFile(deployPath, "utf8");
    await writeFile(
      deployPath,
      deploy.replaceAll("npm run sanity:deploy:status", "npx tsx src/sanity/cli/deploy-status.ts"),
    );

    const result = await checkPipeline({ root });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.join(" ")).toContain("instead of the CLI file directly");
    }
  });
});
