import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { checkIntegrations, type PackageJson } from "../checks/check-integrations";
import { checkLocalization } from "../design/check-localization";
import { extractDesignManifest } from "../design/extract-manifest";
import { materializeContent } from "../design/materialize-content";
import { validatePrototypePackage } from "../design/prototype-package";

export type PilotCheck = {
  name: string;
  passed: boolean;
  detail?: string;
};

export type PilotScenarioResult = {
  name: string;
  success: boolean;
  checks: PilotCheck[];
  errors: string[];
};

export type DeterministicPilotOptions = {
  repoRoot?: string;
};

const SINGLE_SPEC = "tests/engine/fixtures/page-spec-v2/valid-single-locale.json";
const MULTI_SPEC = "tests/engine/fixtures/page-spec-v2/valid-multilocale.json";
const PROTOTYPE_FIXTURE = "tests/engine/fixtures/prototype";

class PilotRecorder {
  readonly checks: PilotCheck[] = [];
  readonly errors: string[] = [];

  check(name: string, passed: boolean, detail?: string): boolean {
    this.checks.push({ name, passed, detail });
    if (!passed) this.errors.push(detail ? `${name}: ${detail}` : name);
    return passed;
  }
}

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

function result(name: string, recorder: PilotRecorder): PilotScenarioResult {
  return {
    name,
    success: recorder.errors.length === 0,
    checks: recorder.checks,
    errors: recorder.errors,
  };
}

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

/**
 * Runs the single-locale deterministic pilot: prototype package validation,
 * manifest extraction, content materialization, and localization checks.
 * It never calls a model or a remote service.
 */
export async function runSingleLocalePilot(
  options: DeterministicPilotOptions = {},
): Promise<PilotScenarioResult> {
  const repoRoot = resolve(options.repoRoot ?? process.cwd());
  const recorder = new PilotRecorder();
  const spec = await readJson<Record<string, unknown>>(join(repoRoot, SINGLE_SPEC));
  const designReference = spec.designReference as {
    entry?: string;
    root?: string;
  };
  const prototypeRoot = join(repoRoot, PROTOTYPE_FIXTURE);
  const tempRoot = await mkdtemp(join(tmpdir(), "pilot-single-"));

  try {
    const packageResult = validatePrototypePackage(prototypeRoot, {
      entry: designReference.entry,
      requireScreenshots: true,
    });

    recorder.check("prototype package is valid", packageResult.success);
    if (!packageResult.success) {
      for (const error of packageResult.errors) {
        recorder.errors.push(`${error.code}: ${error.path}: ${error.message}`);
      }
      return result("single-locale", recorder);
    }

    const manifest = await extractDesignManifest({
      root: prototypeRoot,
      entry: designReference.entry,
      pageId: "index",
      outputPath: join(tempRoot, ".workflow", "design-manifests", "index.json"),
    });
    const sectionIds = manifest.manifest.sections.map((section) => section.id);

    recorder.check(
      "manifest extracts the prototype sections",
      ["nav", "hero", "features"].every((id) => sectionIds.includes(id)),
      `sections: ${sectionIds.join(", ")}`,
    );
    recorder.check(
      "manifest records every viewport",
      manifest.manifest.viewports.length === 0 ||
        ["desktop", "laptop", "tablet", "mobile"].every((viewport) =>
          manifest.manifest.viewports.some((entry) => entry.name === viewport),
        ),
    );

    const materialized = await materializeContent({
      root: tempRoot,
      spec,
      prototypeRoot,
    });

    recorder.check(
      "content materializes",
      materialized.success,
      materialized.success ? undefined : JSON.stringify(materialized.errors),
    );
    if (!materialized.success) return result("single-locale", recorder);

    for (const file of [
      "src/static-data/site-content.ts",
      "src/static-data/pages.ts",
      "src/config/site.ts",
      "src/styles/global.css",
    ]) {
      recorder.check(`generated ${file}`, await exists(join(tempRoot, file)));
    }

    const content = await readFile(join(tempRoot, "src/static-data/site-content.ts"), "utf8");
    recorder.check(
      "static data contains the prototype copy",
      content.includes("Build faster with ACME"),
    );

    const pages = await readFile(join(tempRoot, "src/static-data/pages.ts"), "utf8");
    const heroIndex = pages.indexOf('"hero"');
    const featuresIndex = pages.indexOf('"features"');
    recorder.check("pages module contains the home route", pages.includes('"path": "/"'));
    recorder.check(
      "pages module keeps section order",
      heroIndex >= 0 && featuresIndex > heroIndex,
      pages,
    );

    const site = await readFile(join(tempRoot, "src/config/site.ts"), "utf8");
    recorder.check("site config uses the spec name", site.includes('"name": "ACME SaaS"'));
    recorder.check(
      "site config uses the design token accent",
      site.includes('"themeColor": "#2563eb"'),
    );

    const theme = await readFile(join(tempRoot, "src/styles/global.css"), "utf8");
    recorder.check("theme contains @theme", theme.includes("@theme"));
    recorder.check("theme contains the accent token", theme.includes("--color-accent: #2563eb;"));
    recorder.check("theme contains the sans token", theme.includes("--font-sans:"));

    recorder.check(
      "single-locale does not create src/i18n",
      !(await exists(join(tempRoot, "src/i18n"))),
    );

    const localization = await checkLocalization({ root: tempRoot, spec });
    recorder.check(
      "localization check passes",
      localization.success,
      localization.success ? undefined : JSON.stringify(localization.errors),
    );

    return result("single-locale", recorder);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}

/**
 * Runs the multi-locale deterministic pilot with a temporary copy of the
 * prototype package. It asserts per-locale content, i18n modules, and routing.
 */
export async function runMultiLocalePilot(
  options: DeterministicPilotOptions = {},
): Promise<PilotScenarioResult> {
  const repoRoot = resolve(options.repoRoot ?? process.cwd());
  const recorder = new PilotRecorder();
  const spec = await readJson<Record<string, unknown>>(join(repoRoot, MULTI_SPEC));
  const designReference = spec.designReference as {
    entry?: string;
    root?: string;
  };
  const tempRoot = await mkdtemp(join(tmpdir(), "pilot-multi-"));
  const prototypeRoot = join(tempRoot, designReference.root ?? "prototype");

  try {
    await cp(join(repoRoot, PROTOTYPE_FIXTURE), prototypeRoot, { recursive: true });

    const packageResult = validatePrototypePackage(prototypeRoot, {
      entry: designReference.entry,
      requireScreenshots: true,
    });

    recorder.check("prototype copy is valid", packageResult.success);
    if (!packageResult.success) {
      for (const error of packageResult.errors) {
        recorder.errors.push(`${error.code}: ${error.path}: ${error.message}`);
      }
      return result("multi-locale", recorder);
    }

    const materialized = await materializeContent({ root: tempRoot, spec });

    recorder.check(
      "content materializes",
      materialized.success,
      materialized.success ? undefined : JSON.stringify(materialized.errors),
    );
    if (!materialized.success) return result("multi-locale", recorder);

    for (const file of [
      "src/static-data/en/site-content.ts",
      "src/static-data/pt-br/site-content.ts",
      "src/static-data/pages.ts",
      "src/i18n/routing.ts",
      "src/i18n/locale.ts",
      "src/i18n/content.ts",
    ]) {
      recorder.check(`generated ${file}`, await exists(join(tempRoot, file)));
    }

    const en = await readFile(join(tempRoot, "src/static-data/en/site-content.ts"), "utf8");
    const ptBr = await readFile(join(tempRoot, "src/static-data/pt-br/site-content.ts"), "utf8");
    recorder.check("en content is materialized", en.includes("Build faster with ACME"));
    recorder.check("pt-br content is materialized", ptBr.includes("Build faster with ACME"));

    const routing = await readFile(join(tempRoot, "src/i18n/routing.ts"), "utf8");
    recorder.check(
      "routing reads the configured locales",
      routing.includes("site.locales") && routing.includes("defaultLocale"),
    );
    recorder.check(
      "routing localizes non-default paths",
      routing.includes("localizePath") && routing.includes("`/${locale}/`"),
    );

    const i18nContent = await readFile(join(tempRoot, "src/i18n/content.ts"), "utf8");
    recorder.check(
      "i18n content resolves both locale modules",
      i18nContent.includes("../static-data/en/site-content") &&
        i18nContent.includes("../static-data/pt-br/site-content"),
    );

    const pages = await readFile(join(tempRoot, "src/static-data/pages.ts"), "utf8");
    recorder.check(
      "pages module keeps locale paths",
      pages.includes('"path": "/pt-br/"') && pages.includes('"locale": "pt-br"'),
    );

    const localization = await checkLocalization({ root: tempRoot, spec });
    recorder.check(
      "localization check passes",
      localization.success,
      localization.success ? undefined : JSON.stringify(localization.errors),
    );

    return result("multi-locale", recorder);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}

type SanityCase = {
  name: string;
  spec: Record<string, unknown>;
  packageJson: PackageJson;
  sanityConfig?: boolean;
  files?: Record<string, string>;
  expectedSuccess: boolean;
  expectedCode?: string;
};

async function runSanityCase(testCase: SanityCase): Promise<PilotScenarioResult> {
  const recorder = new PilotRecorder();
  const tempRoot = await mkdtemp(join(tmpdir(), "pilot-sanity-"));

  try {
    if (testCase.sanityConfig) {
      await mkdir(join(tempRoot, "src", "sanity"), { recursive: true });
    }

    for (const [relativePath, contents] of Object.entries(testCase.files ?? {})) {
      const path = join(tempRoot, relativePath);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, contents, "utf8");
    }

    const integration = await checkIntegrations({
      root: tempRoot,
      spec: testCase.spec,
      packageJson: testCase.packageJson,
      specPath: "fixture-page-spec.json",
    });

    recorder.check(
      `${testCase.name}: ${testCase.expectedSuccess ? "passes" : "fails"}`,
      integration.success === testCase.expectedSuccess,
      integration.success ? undefined : JSON.stringify(integration.errors),
    );

    if (testCase.expectedCode) {
      recorder.check(
        `${testCase.name}: reports ${testCase.expectedCode}`,
        !integration.success &&
          integration.errors.some((error) => error.code === testCase.expectedCode),
        !integration.success ? JSON.stringify(integration.errors) : undefined,
      );
    }

    return result(`sanity:${testCase.name}`, recorder);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}

/**
 * Runs the Sanity integration pilot against local fixtures. The harness never
 * resolves a dataset or calls the live Sanity API.
 */
export async function runSanityPilot(): Promise<PilotScenarioResult[]> {
  const noSanity: Record<string, unknown> = { project: { id: "no-sanity" } };
  const withSanity: Record<string, unknown> = {
    project: { id: "with-sanity" },
    integrations: {
      sanity: {
        projectId: "fixture",
        dataset: "production",
        preview: { mode: "on-demand" },
      },
    },
    deployment: { mode: "static", adapter: "vercel" },
  };
  const withoutClient: PackageJson = { dependencies: { astro: "^7.4.2" } };
  const withClient: PackageJson = {
    dependencies: {
      astro: "^7.4.2",
      "@sanity/client": "^7.0.0",
      "@astrojs/vercel": "^11.0.0",
    },
  };
  const withClientOnly: PackageJson = {
    dependencies: { astro: "^7.4.2", "@sanity/client": "^7.0.0" },
  };
  const sanityScripts: Record<string, string> = {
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
  const withStudio: PackageJson = {
    dependencies: {
      astro: "^7.4.2",
      "@sanity/client": "^7.0.0",
      "@sanity/astro": "^3.0.0",
      "@sanity/preview-url-secret": "^4.1.5",
      "@sanity/visual-editing": "^6.2.1",
      "@vercel/stega": "^1.1.0",
      "@astrojs/vercel": "^11.0.0",
    },
    scripts: sanityScripts,
  };
  const withNodeAdapter: PackageJson = {
    dependencies: {
      astro: "^7.4.2",
      "@sanity/client": "^7.0.0",
      "@sanity/astro": "^3.0.0",
      "@sanity/preview-url-secret": "^4.1.5",
      "@sanity/visual-editing": "^6.2.1",
      "@vercel/stega": "^1.1.0",
      "@astrojs/node": "^11.0.0",
    },
    scripts: sanityScripts,
  };
  const previewSpec: Record<string, unknown> = {
    project: { id: "with-preview" },
    integrations: {
      sanity: {
        projectId: "fixture",
        dataset: "production",
        preview: { mode: "on-demand" },
      },
    },
    deployment: { mode: "static", adapter: "node" },
  };
  const privateRoute = (prerender: boolean): string =>
    `---\nexport const prerender = ${prerender};\n---\n<meta name="robots" content="noindex">\n`;
  const previewRoute = `---\nexport const prerender = false;\nimport { VisualEditing } from "@sanity/visual-editing/react";\n---\n<meta name="robots" content="noindex">\n<VisualEditing client:only="react" />\n`;
  const studioImport = [
    "import",
    "{ StudioComponent }",
    "from",
    '"@sanity/astro/studio/studio-component";',
  ].join(" ");
  const studioRoute = `---\nexport const prerender = true;\n${studioImport}\n---\n<meta name="robots" content="noindex">\n<div id="studio"></div>\n`;
  const cliFiles = Object.fromEntries(
    [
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
    ].map((file) => [`src/sanity/cli/${file}`, "export {};\n"]),
  );
  const adminFiles = {
    ...cliFiles,
    "src/pages/admin/index.astro": studioRoute,
    "src/pages/preview/enable.ts":
      'import { validatePreviewUrl } from "@sanity/preview-url-secret";\nexport const GET = () => validatePreviewUrl;\n',
    "src/pages/preview/[...path].astro": previewRoute,
    "src/sanity/studio/structure.ts": 'const title = "Deploy status";\nexport default title;\n',
    "src/sanity/studio/schema/section-content.ts": "export const sectionContent = {};\n",
    "astro.config.mjs":
      "const dataset = process.env.SANITY_DATASET;\nconst withoutStudioRoute = true;\nconst studio = { studioBasePath: '/admin' };\nexport default { dataset, studio, withoutStudioRoute };\n",
    "sanity.config.ts": "export default { dataset: process.env.SANITY_DATASET };\n",
    "public/_headers":
      "/*\n  Strict-Transport-Security: max-age=31536000\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=()\n  X-Frame-Options: DENY\n\n/admin\n  Cache-Control: no-store\n  X-Robots-Tag: noindex\n",
  };

  return Promise.all([
    runSanityCase({
      name: "disabled without client",
      spec: noSanity,
      packageJson: withoutClient,
      expectedSuccess: true,
    }),
    runSanityCase({
      name: "enabled without client",
      spec: withSanity,
      packageJson: withoutClient,
      expectedSuccess: false,
      expectedCode: "sanity_client_missing",
    }),
    runSanityCase({
      name: "enabled with client",
      spec: withSanity,
      packageJson: withStudio,
      files: adminFiles,
      expectedSuccess: true,
    }),
    runSanityCase({
      name: "sanity preview off",
      spec: {
        project: { id: "with-preview-off" },
        integrations: {
          sanity: {
            projectId: "fixture",
            dataset: "production",
            preview: { mode: "off" },
          },
        },
        deployment: { mode: "static", adapter: "vercel" },
      },
      packageJson: withStudio,
      files: adminFiles,
      expectedSuccess: false,
      expectedCode: "sanity_preview_off",
    }),
    runSanityCase({
      name: "enabled without admin",
      spec: withSanity,
      packageJson: withClient,
      expectedSuccess: false,
      expectedCode: "admin_route_missing",
    }),
    runSanityCase({
      name: "disabled with client",
      spec: noSanity,
      packageJson: withClient,
      expectedSuccess: false,
      expectedCode: "sanity_client_unexpected",
    }),
    runSanityCase({
      name: "disabled with sanity config",
      spec: noSanity,
      packageJson: withoutClient,
      sanityConfig: true,
      expectedSuccess: false,
      expectedCode: "sanity_config_unexpected",
    }),
    runSanityCase({
      name: "preview on-demand without adapter",
      spec: {
        project: { id: "with-preview" },
        integrations: {
          sanity: {
            projectId: "fixture",
            dataset: "production",
            preview: { mode: "on-demand" },
          },
        },
      },
      packageJson: withClient,
      expectedSuccess: false,
      expectedCode: "preview_adapter_missing",
    }),
    runSanityCase({
      name: "preview adapter package missing",
      spec: {
        ...previewSpec,
        deployment: { mode: "static", adapter: "vercel" },
      },
      packageJson: withClientOnly,
      expectedSuccess: false,
      expectedCode: "preview_adapter_package_missing",
    }),
    runSanityCase({
      name: "preview without sanity",
      spec: noSanity,
      packageJson: withoutClient,
      files: { "src/pages/preview/index.astro": privateRoute(false) },
      expectedSuccess: false,
      expectedCode: "preview_unexpected",
    }),
    runSanityCase({
      name: "admin without noindex",
      spec: withSanity,
      packageJson: withStudio,
      files: {
        ...adminFiles,
        "src/pages/admin/index.astro": studioRoute.replace(
          '<meta name="robots" content="noindex">',
          "",
        ),
      },
      expectedSuccess: false,
      expectedCode: "admin_route_indexable",
    }),
    runSanityCase({
      name: "preview and admin private",
      spec: previewSpec,
      packageJson: withNodeAdapter,
      files: {
        ...adminFiles,
        ".env.example": "SANITY_PREVIEW_SECRET=\n",
      },
      expectedSuccess: true,
    }),
  ]);
}
