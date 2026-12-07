import { access, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { resolvePreviewRoot } from "../preview/preview-root.mjs";

export type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
};

export type PreviewLike = {
  mode?: string;
  route?: string;
  origin?: string;
};

export type PageSpecLike = {
  integrations?: {
    sanity?: {
      publicContent?: string;
      publish?: { mode?: string; dev?: { mode?: string; runner?: string } } | null;
      preview?: PreviewLike | null;
    } | null;
  } | null;
  deployment?: {
    mode?: string;
    adapter?: string;
    prerender?: string[];
  } | null;
};

export type IntegrationError = { code: string; message: string };

export type IntegrationsResult =
  | { success: true; warnings: string[]; sanityEnabled: boolean }
  | {
      success: false;
      warnings: string[];
      sanityEnabled: boolean;
      errors: IntegrationError[];
    };

export type IntegrationsOptions = {
  root?: string;
  spec: PageSpecLike;
  packageJson?: PackageJson;
  specPath?: string;
  requireAdmin?: boolean;
};

const SANITY_CLIENT = "@sanity/client";
const SANITY_ASTRO = "@sanity/astro";
const SANITY_PREVIEW_URL_SECRET = "@sanity/preview-url-secret";
const SANITY_VISUAL_EDITING = "@sanity/visual-editing";
const SANITY_STEGA = "@vercel/stega";
const SPEC_CANDIDATES = ["page-spec.json"];
const DEFAULT_PREVIEW_ROUTE = "/preview";
const ADMIN_ROUTE = "/admin";

const ADAPTER_PACKAGES: Record<string, string> = {
  node: "@astrojs/node",
  vercel: "@astrojs/vercel",
  netlify: "@astrojs/netlify",
  cloudflare: "@astrojs/cloudflare",
};

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

async function findSpec(root: string): Promise<string | undefined> {
  for (const candidate of SPEC_CANDIDATES) {
    if (await exists(join(root, candidate))) return candidate;
  }
  return undefined;
}

async function hasSanityConfig(root: string): Promise<boolean> {
  if (await exists(join(root, "src", "sanity"))) return true;

  const entries = await readdir(root, { withFileTypes: true });
  return entries.some((entry) => entry.isFile() && entry.name.startsWith("sanity.config."));
}

function hasSanityClient(packageJson: PackageJson): boolean {
  return [
    packageJson.dependencies,
    packageJson.devDependencies,
    packageJson.optionalDependencies,
    packageJson.peerDependencies,
  ].some((dependencies) => Boolean(dependencies?.[SANITY_CLIENT]));
}

function hasPackage(packageJson: PackageJson, name: string): boolean {
  return [
    packageJson.dependencies,
    packageJson.devDependencies,
    packageJson.optionalDependencies,
    packageJson.peerDependencies,
  ].some((dependencies) => Boolean(dependencies?.[name]));
}

function routeBasePath(root: string, route: string): string {
  return join(root, "src", "pages", route.replace(/^\/+|\/+$/g, ""));
}

async function collectSourceFiles(directory: string): Promise<string[]> {
  if (!(await exists(directory))) return [];

  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectSourceFiles(path)));
      continue;
    }
    if (/\.(astro|ts|tsx|js|mjs)$/.test(entry.name)) files.push(path);
  }

  return files;
}

async function routeSourceFiles(root: string, route: string): Promise<string[]> {
  const base = routeBasePath(root, route);
  const files: string[] = [];

  for (const extension of ["astro", "ts", "tsx", "js", "mjs"]) {
    const candidate = `${base}.${extension}`;
    if (await exists(candidate)) files.push(candidate);
  }

  files.push(...(await collectSourceFiles(base)));
  return files;
}

async function routeSourceText(root: string, route: string): Promise<string | undefined> {
  const files = await routeSourceFiles(root, route);
  if (files.length === 0) return undefined;

  const contents = await Promise.all(files.map((file) => readFile(file, "utf8")));
  return contents.join("\n");
}

async function hasRootSanityConfig(root: string): Promise<boolean> {
  const entries = await readdir(root, { withFileTypes: true });
  return entries.some((entry) => entry.isFile() && entry.name.startsWith("sanity.config."));
}

function usesEmbeddedStudio(source: string | undefined): boolean {
  return Boolean(source && /@sanity\/astro|StudioComponent|studioBasePath/.test(source));
}

function headerBlock(headers: string, route: string): string {
  const lines = headers.split(/\r?\n/);
  const start = lines.findIndex((line) => {
    const value = line.trim();
    return value === route || value === `${route}/*`;
  });
  if (start < 0) return "";

  let end = start + 1;
  while (end < lines.length && !/^\S/.test(lines[end] ?? "")) end += 1;
  return lines.slice(start + 1, end).join("\n");
}

async function hasAdminHeaders(root: string): Promise<boolean> {
  const path = join(root, "public", "_headers");
  if (!(await exists(path))) return false;

  const block = headerBlock(await readFile(path, "utf8"), ADMIN_ROUTE);
  return /cache-control:[^\n]*no-store/i.test(block) && /x-robots-tag:[^\n]*noindex/i.test(block);
}

async function hasAdminInSitemap(root: string): Promise<boolean> {
  const path = join(resolvePreviewRoot(root), "sitemap.xml");
  if (!(await exists(path))) return false;

  const sitemap = await readFile(path, "utf8");
  return /<loc>[^<]*\/admin(?:[</]|$)/i.test(sitemap);
}

async function collectHtmlFiles(directory: string): Promise<string[]> {
  if (!(await exists(directory))) return [];

  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectHtmlFiles(path)));
      continue;
    }
    if (entry.name.endsWith(".html")) files.push(path);
  }

  return files;
}

async function hasPublicAdminLink(root: string): Promise<boolean> {
  const files = await collectHtmlFiles(resolvePreviewRoot(root));
  const publicFiles = files.filter((file) => !/[\\/]admin(?:[\\/]|\.html$)/i.test(file));

  for (const file of publicFiles) {
    const content = await readFile(file, "utf8");
    if (/href=["'][^"']*\/admin(?:\/|["'#?])/i.test(content)) return true;
  }

  return false;
}

async function envExampleExposesPreviewSecret(root: string): Promise<boolean> {
  const path = join(root, ".env.example");
  if (!(await exists(path))) return false;
  const content = await readFile(path, "utf8");
  return /^PUBLIC_[A-Z0-9_]*PREVIEW/im.test(content);
}

const ASTRO_CONFIG_CANDIDATES = ["astro.config.mjs", "astro.config.ts", "astro.config.js"];
const SANITY_CONFIG_CANDIDATES = [
  "sanity.config.ts",
  "sanity.config.js",
  "src/sanity/config.ts",
  "src/config/sanity.ts",
];
const SANITY_DATASET_ENV_PATTERN = /PUBLIC_SANITY_DATASET|SANITY_DATASET/;
const PUBLIC_PAGE_PATTERN = /\.(astro|ts|tsx|js|mjs)$/;
const SANITY_READ_PATTERN =
  /resolvePreviewSiteContent|resolveSiteContent|from\s+["'][^"']*sanity\//;

async function astroConfigSource(root: string): Promise<string | undefined> {
  for (const candidate of ASTRO_CONFIG_CANDIDATES) {
    const path = join(root, candidate);
    if (await exists(path)) return readFile(path, "utf8");
  }

  return undefined;
}

async function configResolvesSanityDatasetFromEnv(root: string): Promise<boolean> {
  const astroSource = await astroConfigSource(root);
  if (!astroSource || !SANITY_DATASET_ENV_PATTERN.test(astroSource)) return false;

  for (const candidate of SANITY_CONFIG_CANDIDATES) {
    const path = join(root, candidate);
    if (!(await exists(path))) continue;
    if (SANITY_DATASET_ENV_PATTERN.test(await readFile(path, "utf8"))) return true;
  }

  return false;
}

async function configUsesStudioRoute(root: string): Promise<boolean> {
  const source = await astroConfigSource(root);
  return source !== undefined && /studioBasePath/.test(source);
}

async function configSuppressesStudioRoute(root: string): Promise<boolean> {
  const source = await astroConfigSource(root);
  return source !== undefined && /withoutStudioRoute|studioRoute\s*:\s*false/.test(source);
}

async function publicPagesReadingSanity(root: string): Promise<string[]> {
  return collectPublicPages(root, SANITY_READ_PATTERN);
}

async function collectPublicPages(root: string, pattern: RegExp): Promise<string[]> {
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

  const offenders: string[] = [];
  for (const file of files) {
    const relative = file.slice(root.length + 1).replaceAll("\\", "/");
    if (relative.startsWith("src/pages/preview/") || relative.startsWith("src/pages/admin/")) {
      continue;
    }
    if (relative.startsWith("src/pages/api/")) continue;
    if (pattern.test(await readFile(file, "utf8"))) offenders.push(relative);
  }

  return offenders;
}

const SANITY_CLI_FILES = [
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

const SANITY_CLI_SCRIPTS = [
  "sanity:seed",
  "sanity:seed:reset",
  "sanity:seed:production",
  "sanity:seed:production:reset",
  "sanity:media",
  "sanity:media:check",
  "sanity:copy:pull",
  "sanity:copy:check",
  "sanity:content:pull",
  "sanity:content:check",
  "sanity:assets:orphans",
  "sanity:assets:prune",
] as const;

async function checkScriptTarget(
  root: string,
  script: string,
  command: string,
  errors: IntegrationError[],
): Promise<void> {
  const target = command.match(/src\/sanity\/cli\/[\w.-]+\.ts/)?.[0];
  if (!target) return;
  if (!(await exists(join(root, target)))) {
    errors.push({
      code: "sanity_cli_script_target_missing",
      message: `package.json ${script} points at ${target}, which does not exist.`,
    });
  }
}

async function checkSanityCli(
  root: string,
  spec: PageSpecLike,
  packageJson: PackageJson,
  errors: IntegrationError[],
): Promise<void> {
  const sanity = spec.integrations?.sanity;
  const scripts = packageJson.scripts ?? {};

  if (!sanity) {
    for (const path of [
      "src/sanity/cli",
      "src/images",
      "src/assets/sanity",
      "src/pages/api/sanity",
    ]) {
      if (await exists(join(root, path))) {
        errors.push({
          code: "sanity_cli_unexpected",
          message: `Sanity is not enabled in the PageSpec but ${path} exists.`,
        });
      }
    }
    for (const name of Object.keys(scripts)) {
      if (name.startsWith("sanity:")) {
        errors.push({
          code: "sanity_cli_unexpected",
          message: `Sanity is not enabled in the PageSpec but package.json exposes ${name}.`,
        });
      }
    }
    return;
  }

  const cliRoot = join(root, "src", "sanity", "cli");
  if (!(await exists(cliRoot))) {
    errors.push({
      code: "sanity_cli_missing",
      message: "Sanity is enabled but src/sanity/cli is missing.",
    });
  }

  for (const file of SANITY_CLI_FILES) {
    if (!(await exists(join(cliRoot, file)))) {
      errors.push({
        code: "sanity_cli_file_missing",
        message: `src/sanity/cli/${file} is required when Sanity is enabled.`,
      });
    }
  }

  for (const script of SANITY_CLI_SCRIPTS) {
    if (!scripts[script]) {
      errors.push({
        code: "sanity_cli_script_missing",
        message: `package.json must expose ${script} when Sanity is enabled.`,
      });
      continue;
    }
    await checkScriptTarget(root, script, scripts[script], errors);
  }

  const autoPublish = (sanity.publish?.mode ?? "manual") === "auto";
  if (!autoPublish) return;

  for (const file of ["publish-test.ts", "deploy-status.ts", "baseline-check.ts"]) {
    if (!(await exists(join(cliRoot, file)))) {
      errors.push({
        code: "sanity_publish_cli_missing",
        message: `src/sanity/cli/${file} is required for auto publish.`,
      });
    }
  }

  for (const script of ["sanity:publish:test", "sanity:deploy:status", "sanity:baseline:check"]) {
    if (!scripts[script]) {
      errors.push({
        code: "sanity_publish_script_missing",
        message: `package.json must expose ${script} for auto publish.`,
      });
      continue;
    }
    await checkScriptTarget(root, script, scripts[script], errors);
  }

  for (const route of ["publish.ts", "status.ts"]) {
    if (!(await exists(join(root, "src", "pages", "api", "sanity", route)))) {
      errors.push({
        code: "sanity_publish_route_missing",
        message: `src/pages/api/sanity/${route} is required for auto publish.`,
      });
    }
  }

  if (!(await exists(join(root, "src", "sanity", "studio", "schema", "deployment-status.ts")))) {
    errors.push({
      code: "sanity_deploy_status_schema_missing",
      message: "The deploymentStatus Studio schema is required for auto publish.",
    });
  }
}

export async function checkIntegrations(options: IntegrationsOptions): Promise<IntegrationsResult> {
  const root = resolve(options.root ?? process.cwd());
  const specPath = options.specPath ?? (await findSpec(root)) ?? "PageSpec";

  let packageJson = options.packageJson;
  if (!packageJson) {
    try {
      packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as PackageJson;
    } catch {
      return {
        success: false,
        warnings: [],
        sanityEnabled: Boolean(options.spec.integrations?.sanity),
        errors: [
          {
            code: "package_json_missing",
            message: `Could not read package.json in ${root}.`,
          },
        ],
      };
    }
  }

  const sanityEnabled = Boolean(options.spec.integrations?.sanity);
  const requireAdmin = options.requireAdmin ?? true;
  const sanityClientInstalled = hasSanityClient(packageJson);
  const sanityConfigPresent = await hasSanityConfig(root);
  const rootSanityConfigPresent = await hasRootSanityConfig(root);
  const preview = options.spec.integrations?.sanity?.preview;
  const previewMode = preview?.mode ?? "off";
  const previewRoute = preview?.route ?? DEFAULT_PREVIEW_ROUTE;
  const deployment = options.spec.deployment ?? {};
  const errors: IntegrationError[] = [];

  if (sanityEnabled && !sanityClientInstalled) {
    errors.push({
      code: "sanity_client_missing",
      message: `Sanity is enabled in ${specPath} but ${SANITY_CLIENT} is missing from package.json.`,
    });
  }

  if (!sanityEnabled && sanityClientInstalled) {
    errors.push({
      code: "sanity_client_unexpected",
      message: `Sanity is not enabled in ${specPath} but ${SANITY_CLIENT} is installed.`,
    });
  }

  if (!sanityEnabled && sanityConfigPresent) {
    errors.push({
      code: "sanity_config_unexpected",
      message: `Sanity is not enabled in ${specPath} but a Sanity config or src/sanity/ exists.`,
    });
  }

  const previewSource = await routeSourceText(root, previewRoute);
  const adminSource = await routeSourceText(root, ADMIN_ROUTE);

  if (!sanityEnabled && previewSource !== undefined) {
    errors.push({
      code: "preview_unexpected",
      message: `Sanity is not enabled in ${specPath} but the preview route "${previewRoute}" exists.`,
    });
  }

  if (!sanityEnabled && adminSource !== undefined) {
    errors.push({
      code: "admin_unexpected",
      message: `Sanity is not enabled in ${specPath} but an editorial route exists at "${ADMIN_ROUTE}".`,
    });
  }

  if (adminSource !== undefined && !/noindex/i.test(adminSource)) {
    errors.push({
      code: "admin_route_indexable",
      message: `The editorial route "${ADMIN_ROUTE}" must render a noindex robots directive.`,
    });
  }

  if (sanityEnabled && requireAdmin) {
    if (adminSource === undefined) {
      errors.push({
        code: "admin_route_missing",
        message: `Sanity is enabled in ${specPath}, so the embedded Studio route "${ADMIN_ROUTE}" is required.`,
      });
    } else {
      if (!usesEmbeddedStudio(adminSource)) {
        errors.push({
          code: "admin_studio_missing",
          message: `The route "${ADMIN_ROUTE}" must mount the embedded Sanity Studio through @sanity/astro.`,
        });
      } else if (!hasPackage(packageJson, SANITY_ASTRO)) {
        errors.push({
          code: "sanity_studio_package_missing",
          message: `The embedded Studio is configured but ${SANITY_ASTRO} is missing from package.json.`,
        });
      }

      if (!rootSanityConfigPresent) {
        errors.push({
          code: "sanity_config_missing",
          message: `Sanity is enabled in ${specPath} but the root sanity.config.* file is missing.`,
        });
      }

      if (!(await hasAdminHeaders(root))) {
        errors.push({
          code: "admin_headers_missing",
          message: `The route "${ADMIN_ROUTE}" must set Cache-Control: no-store and X-Robots-Tag: noindex in public/_headers.`,
        });
      }

      if (await hasAdminInSitemap(root)) {
        errors.push({
          code: "admin_in_sitemap",
          message: `The route "${ADMIN_ROUTE}" must never appear in sitemap.xml.`,
        });
      }

      if (await hasPublicAdminLink(root)) {
        errors.push({
          code: "admin_linked_from_public_page",
          message: `The route "${ADMIN_ROUTE}" must never be linked from a public page.`,
        });
      }

      if ((await configUsesStudioRoute(root)) && !(await configSuppressesStudioRoute(root))) {
        errors.push({
          code: "admin_route_duplicate",
          message: `The project owns "${ADMIN_ROUTE}", but astro.config still lets @sanity/astro inject its own Studio route. Suppress the injected route so a single static route exists.`,
        });
      }
    }
  }

  if (sanityEnabled) {
    const publicSanityAllowed = options.spec.integrations?.sanity?.publicContent === "published";

    if (!(await configResolvesSanityDatasetFromEnv(root))) {
      errors.push({
        code: "sanity_dataset_env_missing",
        message:
          "Sanity is enabled but astro.config or the Sanity config does not resolve the dataset from PUBLIC_SANITY_DATASET/SANITY_DATASET; a hardcoded dataset makes develop and production share content.",
      });
    }

    if (!publicSanityAllowed) {
      const offenders = await publicPagesReadingSanity(root);
      if (offenders.length > 0) {
        errors.push({
          code: "public_page_reads_sanity",
          message: `Public pages must render src/static-data and never read Sanity: ${offenders.join(", ")}.`,
        });
      }
    }
  }

  if (sanityEnabled && previewMode === "off") {
    errors.push({
      code: "sanity_preview_off",
      message: `Sanity is enabled in ${specPath}, so preview.mode must be "on-demand" ("build" is only for static hosts).`,
    });
  }

  if (sanityEnabled && previewMode !== "off") {
    if (previewMode === "on-demand" && !deployment.adapter) {
      errors.push({
        code: "preview_adapter_missing",
        message: `Preview mode "on-demand" requires deployment.adapter, which identifies the deployment host.`,
      });
    }

    if (previewMode === "on-demand" && deployment.adapter) {
      const adapterPackage = ADAPTER_PACKAGES[deployment.adapter];
      if (adapterPackage && !hasPackage(packageJson, adapterPackage)) {
        errors.push({
          code: "preview_adapter_package_missing",
          message: `deployment.adapter is "${deployment.adapter}" but ${adapterPackage} is missing from package.json.`,
        });
      }
    }

    if (previewMode === "build" && deployment.adapter) {
      errors.push({
        code: "preview_build_with_adapter",
        message: `Preview mode "build" is for static hosts and must not declare deployment.adapter.`,
      });
    }

    if (previewMode === "build" && !preview?.origin) {
      errors.push({
        code: "preview_origin_missing",
        message: `Preview mode "build" requires preview.origin.`,
      });
    }

    if ((deployment.prerender ?? []).includes(previewRoute)) {
      errors.push({
        code: "preview_route_prerendered",
        message: `The preview route "${previewRoute}" must never be listed in deployment.prerender.`,
      });
    }

    if (previewSource === undefined) {
      errors.push({
        code: "preview_route_missing",
        message: `Preview mode is "${previewMode}" but no source route exists at "${previewRoute}".`,
      });
    } else if (!/noindex/i.test(previewSource)) {
      errors.push({
        code: "preview_route_indexable",
        message: `The preview route "${previewRoute}" must render a noindex robots directive.`,
      });
    }

    if (!hasPackage(packageJson, SANITY_PREVIEW_URL_SECRET)) {
      errors.push({
        code: "preview_secret_package_missing",
        message: `Preview mode is "${previewMode}" but ${SANITY_PREVIEW_URL_SECRET} is missing from package.json.`,
      });
    }

    if (!hasPackage(packageJson, SANITY_VISUAL_EDITING)) {
      errors.push({
        code: "preview_visual_editing_package_missing",
        message: `Preview mode is "${previewMode}" but ${SANITY_VISUAL_EDITING} is missing from package.json.`,
      });
    }

    if (!hasPackage(packageJson, SANITY_STEGA)) {
      errors.push({
        code: "preview_stega_package_missing",
        message: `Preview mode is "${previewMode}" but ${SANITY_STEGA} is missing from package.json.`,
      });
    }

    if (previewSource !== undefined && !/VisualEditing/.test(previewSource)) {
      errors.push({
        code: "preview_visual_editing_missing",
        message: `The preview route must mount @sanity/visual-editing VisualEditing.`,
      });
    }

    const enableSource = await routeSourceText(root, `${previewRoute}/enable`);
    if (enableSource === undefined) {
      errors.push({
        code: "preview_enable_missing",
        message: `Preview mode is "${previewMode}" but no enable route exists at "${previewRoute}/enable".`,
      });
    } else if (!/validatePreviewUrl/.test(enableSource)) {
      errors.push({
        code: "preview_enable_static_secret",
        message: `The preview enable route must validate the Studio-minted secret with validatePreviewUrl.`,
      });
    }

    if (await envExampleExposesPreviewSecret(root)) {
      errors.push({
        code: "preview_secret_public_prefix",
        message: ".env.example exposes a preview secret with a PUBLIC_ prefix.",
      });
    }
  }

  if (sanityEnabled) {
    const structurePath = join(root, "src", "sanity", "studio", "structure.ts");
    if (!(await exists(structurePath))) {
      errors.push({
        code: "studio_structure_missing",
        message: "Sanity is enabled but src/sanity/studio/structure.ts is missing.",
      });
    } else {
      const structure = await readFile(structurePath, "utf8");
      if (!/Deploy status/.test(structure)) {
        errors.push({
          code: "deploy_status_label_missing",
          message: "The Studio structure must label the deployment status item as Deploy status.",
        });
      }
      if (/Site status/.test(structure)) {
        errors.push({
          code: "site_status_label_stale",
          message: "The Studio structure must use Deploy status instead of Site status.",
        });
      }
    }

    if (!(await exists(join(root, "src", "sanity", "studio", "schema", "section-content.ts")))) {
      errors.push({
        code: "section_content_schema_missing",
        message: "Sanity is enabled but the sectionContent schema is missing.",
      });
    }
  }

  await checkSanityCli(root, options.spec, packageJson, errors);

  if (errors.length > 0) {
    return { success: false, warnings: [], sanityEnabled, errors };
  }

  return { success: true, warnings: [], sanityEnabled };
}

async function main(): Promise<void> {
  const root = process.cwd();
  const args = process.argv.slice(2);
  const specPath = await findSpec(root);

  if (!specPath) {
    console.error(
      `[integrations] No PageSpec found. Expected one of: ${SPEC_CANDIDATES.join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }

  const spec = JSON.parse(await readFile(join(root, specPath), "utf8")) as PageSpecLike;
  const result = await checkIntegrations({
    root,
    spec,
    specPath,
    requireAdmin: !args.includes("--no-admin"),
  });

  if (!result.success) {
    for (const error of result.errors) console.error(`[integrations] ${error.message}`);
    process.exitCode = 1;
    return;
  }

  console.warn(
    `✅ Integrations match ${specPath} (Sanity ${result.sanityEnabled ? "enabled" : "disabled"}).`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(`[integrations] ${(error as Error).message}`);
    process.exitCode = 1;
  });
}
