import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkIntegrations,
  type PageSpecLike,
  type PackageJson,
} from "../../../scripts/checks/check-integrations";

async function temporaryRoot(): Promise<string> {
  return mkdtemp(join(tmpdir(), "integrations-"));
}

describe("checkIntegrations without Sanity", () => {
  it("accepts a project with no Sanity artifacts", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects an installed Sanity client when the integration is absent", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: { dependencies: { "@sanity/client": "1.0.0" } },
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_client_unexpected");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a Sanity source tree when the integration is absent", async () => {
    const root = await temporaryRoot();
    try {
      await mkdir(join(root, "src", "sanity"), { recursive: true });
      await writeFile(join(root, "src", "sanity", "client.ts"), "export {};\n");

      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_config_unexpected");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects an enabled integration without the Sanity client", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: {
          integrations: {
            sanity: { preview: { mode: "on-demand" } },
          },
        },
        packageJson: {},
        specPath: "page-spec.json",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.map((error) => error.code)).toContain("sanity_client_missing");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function sanityProject(config: string): Promise<string> {
  const root = await temporaryRoot();
  await writeFile(join(root, "sanity.config.ts"), "export default {};\n");
  await mkdir(join(root, "src", "pages", "admin"), { recursive: true });
  await writeFile(
    join(root, "src", "pages", "admin", "index.astro"),
    '---\nimport { StudioComponent } from "@sanity/astro/studio/studio-component";\n---\n<meta name="robots" content="noindex, nofollow" />\n<StudioComponent client:load />\n',
  );
  await mkdir(join(root, "src", "sanity", "studio", "schema"), { recursive: true });
  await writeFile(
    join(root, "src", "sanity", "studio", "structure.ts"),
    'const DeployStatus = "Deploy status";\nexport default DeployStatus;\n',
  );
  await writeFile(
    join(root, "src", "sanity", "studio", "schema", "section-content.ts"),
    "export const sectionContent = {};\n",
  );
  await mkdir(join(root, "public"), { recursive: true });
  await writeFile(
    join(root, "public", "_headers"),
    "/admin\n  Cache-Control: no-store\n  X-Robots-Tag: noindex\n",
  );
  await writeFile(join(root, "astro.config.mjs"), config);
  return root;
}

const SANITY_SPEC = {
  integrations: { sanity: { preview: { mode: "off" } } },
} as const;

const SANITY_PACKAGES = {
  dependencies: {
    "@sanity/client": "8.0.0",
    "@sanity/astro": "4.0.0",
    "@sanity/visual-editing": "6.2.1",
    "@vercel/stega": "1.1.0",
  },
};

function errorCodes(result: Awaited<ReturnType<typeof checkIntegrations>>): string[] {
  return result.success ? [] : result.errors.map((error) => error.code);
}

describe("checkIntegrations admin route ownership", () => {
  it("rejects a project page that competes with the injected Studio route", async () => {
    const root = await sanityProject(
      'import sanity from "@sanity/astro";\nexport default { integrations: [sanity({ studioBasePath: "/admin" })] };\n',
    );
    try {
      const result = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("admin_route_duplicate");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a project that suppresses the injected Studio route", async () => {
    const root = await sanityProject(
      'import sanity from "@sanity/astro";\nexport default { integrations: [withoutStudioRoute(sanity({ studioBasePath: "/admin" }))] };\n',
    );
    try {
      const result = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).not.toContain("admin_route_duplicate");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("checkIntegrations Sanity environment", () => {
  it("requires the dataset to resolve from the environment", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      const missing = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });
      expect(errorCodes(missing)).toContain("sanity_dataset_env_missing");

      await mkdir(join(root, "src", "sanity"), { recursive: true });
      await writeFile(
        join(root, "astro.config.mjs"),
        'const dataset = process.env.SANITY_DATASET ?? "production";\nexport default { dataset };\n',
      );
      await writeFile(
        join(root, "src", "sanity", "config.ts"),
        'export const SANITY_DATASET = process.env.SANITY_DATASET ?? "production";\n',
      );

      const configured = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });
      expect(errorCodes(configured)).not.toContain("sanity_dataset_env_missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("checkIntegrations public copy", () => {
  it("rejects a public page that reads Sanity", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      await writeFile(
        join(root, "src", "pages", "index.astro"),
        '---\nimport { resolvePreviewSiteContent } from "../sanity/resolver";\n---\n',
      );

      const result = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("public_page_reads_sanity");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a preview route that reads Sanity", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      await mkdir(join(root, "src", "pages", "preview"), { recursive: true });
      await writeFile(
        join(root, "src", "pages", "preview", "[...path].astro"),
        '---\nimport { resolvePreviewSiteContent } from "../../sanity/resolver";\n---\n',
      );

      const result = await checkIntegrations({
        root,
        spec: SANITY_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).not.toContain("public_page_reads_sanity");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

const CLI_FILES = [
  "env.ts",
  "client.ts",
  "manifest.ts",
  "media-url.ts",
  "media.ts",
  "media-pull.ts",
  "media-check.ts",
  "seed.ts",
  "copy.ts",
  "copy-pull.ts",
  "copy-check.ts",
  "content.ts",
  "content-pull.ts",
  "content-check.ts",
  "assets.ts",
  "assets-orphans.ts",
  "assets-prune.ts",
] as const;

const CLI_SCRIPTS: Record<string, string> = {
  "sanity:seed": "node seed.mjs",
  "sanity:seed:reset": "node seed.mjs",
  "sanity:seed:production": "node seed.mjs",
  "sanity:seed:production:reset": "node seed.mjs",
  "sanity:media": "node media.mjs",
  "sanity:media:check": "node media.mjs",
  "sanity:copy:pull": "node copy.mjs",
  "sanity:copy:check": "node copy.mjs",
  "sanity:content:pull": "node content.mjs",
  "sanity:content:check": "node content.mjs",
  "sanity:assets:orphans": "node assets.mjs",
  "sanity:assets:prune": "node assets.mjs",
};

const AUTO_CLI_FILES = ["publish-test.ts", "deploy-status.ts", "baseline-check.ts"] as const;

const AUTO_SCRIPTS: Record<string, string> = {
  "sanity:publish:test": "node publish-test.mjs",
  "sanity:deploy:status": "node deploy-status.mjs",
  "sanity:baseline:check": "node baseline-check.mjs",
};

type CliFixtureOptions = {
  auto?: boolean;
  omitFile?: string;
  omitScript?: string;
};

async function writeSanityCli(
  root: string,
  options: CliFixtureOptions = {},
): Promise<{ scripts: Record<string, string> }> {
  const auto = options.auto ?? false;
  const files = [...CLI_FILES, ...(auto ? AUTO_CLI_FILES : [])];
  await mkdir(join(root, "src", "sanity", "cli"), { recursive: true });
  for (const file of files) {
    if (file === options.omitFile) continue;
    await writeFile(join(root, "src", "sanity", "cli", file), "export {};\n");
  }

  if (auto) {
    await mkdir(join(root, "src", "pages", "api", "sanity"), { recursive: true });
    await writeFile(join(root, "src", "pages", "api", "sanity", "publish.ts"), "export {};\n");
    await writeFile(join(root, "src", "pages", "api", "sanity", "status.ts"), "export {};\n");
    await mkdir(join(root, "src", "sanity", "studio", "schema"), { recursive: true });
    await writeFile(
      join(root, "src", "sanity", "studio", "schema", "deployment-status.ts"),
      "export {};\n",
    );
  }

  const scripts = { ...(auto ? { ...CLI_SCRIPTS, ...AUTO_SCRIPTS } : CLI_SCRIPTS) };
  if (options.omitScript) delete scripts[options.omitScript];
  return { scripts };
}

function sanitySpec(auto: boolean): PageSpecLike {
  return {
    integrations: {
      sanity: {
        preview: { mode: "on-demand" },
        publish: { mode: auto ? "auto" : "manual" },
      },
    },
    deployment: { adapter: "vercel" },
  };
}

const SANITY_PACKAGES_WITH_ADAPTER: PackageJson = {
  dependencies: {
    "@sanity/client": "8.0.0",
    "@sanity/astro": "4.0.0",
    "@astrojs/vercel": "11.0.0",
  },
};

describe("checkIntegrations preview Studio secret", () => {
  const PREVIEW_SPEC = {
    integrations: { sanity: { preview: { mode: "on-demand" } } },
    deployment: { adapter: "vercel" },
  } as const;

  it("requires the Studio preview secret package and validator", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      await mkdir(join(root, "src", "pages", "preview"), { recursive: true });
      await writeFile(
        join(root, "src", "pages", "preview", "enable.ts"),
        "export const GET = () => new Response(null);\n",
      );

      const result = await checkIntegrations({
        root,
        spec: PREVIEW_SPEC,
        packageJson: SANITY_PACKAGES,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("preview_secret_package_missing");
      expect(errorCodes(result)).toContain("preview_enable_static_secret");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts the Studio preview secret package and validator", async () => {
    const root = await sanityProject("export default {};\n");
    try {
      await mkdir(join(root, "src", "pages", "preview"), { recursive: true });
      await writeFile(
        join(root, "src", "pages", "preview", "enable.ts"),
        'import { validatePreviewUrl } from "@sanity/preview-url-secret";\nexport const GET = () => validatePreviewUrl;\n',
      );

      const result = await checkIntegrations({
        root,
        spec: PREVIEW_SPEC,
        packageJson: {
          dependencies: {
            "@sanity/client": "8.0.0",
            "@sanity/astro": "4.0.0",
            "@sanity/preview-url-secret": "4.1.5",
            "@sanity/visual-editing": "6.2.1",
            "@vercel/stega": "1.1.0",
            "@astrojs/vercel": "11.0.0",
          },
        },
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).not.toContain("preview_secret_package_missing");
      expect(errorCodes(result)).not.toContain("preview_enable_static_secret");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("checkIntegrations Sanity CLI contract", () => {
  it("requires the CLI directory when Sanity is enabled", async () => {
    const root = await temporaryRoot();
    try {
      const result = await checkIntegrations({
        root,
        spec: sanitySpec(false),
        packageJson: SANITY_PACKAGES_WITH_ADAPTER,
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("sanity_cli_missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires every CLI module when Sanity is enabled", async () => {
    const root = await temporaryRoot();
    try {
      const { scripts } = await writeSanityCli(root, { omitFile: "content-pull.ts" });

      const result = await checkIntegrations({
        root,
        spec: sanitySpec(false),
        packageJson: { ...SANITY_PACKAGES_WITH_ADAPTER, scripts },
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("sanity_cli_file_missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires every promotion script when Sanity is enabled", async () => {
    const root = await temporaryRoot();
    try {
      const { scripts } = await writeSanityCli(root, { omitScript: "sanity:content:pull" });

      const result = await checkIntegrations({
        root,
        spec: sanitySpec(false),
        packageJson: { ...SANITY_PACKAGES_WITH_ADAPTER, scripts },
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("sanity_cli_script_missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a complete manual CLI", async () => {
    const root = await temporaryRoot();
    try {
      const { scripts } = await writeSanityCli(root);

      const result = await checkIntegrations({
        root,
        spec: sanitySpec(false),
        packageJson: { ...SANITY_PACKAGES_WITH_ADAPTER, scripts },
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).not.toContain("sanity_cli_missing");
      expect(errorCodes(result)).not.toContain("sanity_cli_file_missing");
      expect(errorCodes(result)).not.toContain("sanity_cli_script_missing");
      expect(errorCodes(result)).not.toContain("sanity_publish_cli_missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("requires the publish and deploy status CLI modules for auto publish", async () => {
    const root = await temporaryRoot();
    try {
      const { scripts } = await writeSanityCli(root);

      const result = await checkIntegrations({
        root,
        spec: sanitySpec(true),
        packageJson: { ...SANITY_PACKAGES_WITH_ADAPTER, scripts },
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("sanity_publish_cli_missing");
      expect(errorCodes(result)).toContain("sanity_publish_script_missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("accepts a complete auto publish CLI", async () => {
    const root = await temporaryRoot();
    try {
      const { scripts } = await writeSanityCli(root, { auto: true });

      const result = await checkIntegrations({
        root,
        spec: sanitySpec(true),
        packageJson: { ...SANITY_PACKAGES_WITH_ADAPTER, scripts },
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).not.toContain("sanity_publish_cli_missing");
      expect(errorCodes(result)).not.toContain("sanity_publish_script_missing");
      expect(errorCodes(result)).not.toContain("sanity_publish_route_missing");
      expect(errorCodes(result)).not.toContain("sanity_deploy_status_schema_missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a script that points at a missing CLI file", async () => {
    const root = await temporaryRoot();
    try {
      const { scripts } = await writeSanityCli(root);
      scripts["sanity:media"] = "npx tsx src/sanity/cli/missing-media.ts";

      const result = await checkIntegrations({
        root,
        spec: sanitySpec(false),
        packageJson: { ...SANITY_PACKAGES_WITH_ADAPTER, scripts },
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("sanity_cli_script_target_missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects CLI artifacts when Sanity is absent", async () => {
    const root = await temporaryRoot();
    try {
      await mkdir(join(root, "src", "sanity", "cli"), { recursive: true });
      await writeFile(join(root, "src", "sanity", "cli", "seed.ts"), "export {};\n");

      const result = await checkIntegrations({
        root,
        spec: {},
        packageJson: { scripts: { "sanity:media": "node media.mjs" } },
        specPath: "page-spec.json",
      });

      expect(errorCodes(result)).toContain("sanity_cli_unexpected");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
