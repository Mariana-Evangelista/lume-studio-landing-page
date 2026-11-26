import { access, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

export type PreviewLike = {
  mode?: string;
  route?: string;
  origin?: string;
};

export type PageSpecLike = {
  integrations?: {
    sanity?: { preview?: PreviewLike | null } | null;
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
};

const SANITY_CLIENT = "@sanity/client";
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
  return entries.some(
    (entry) => entry.isFile() && entry.name.startsWith("sanity.config."),
  );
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

async function envExampleExposesPreviewSecret(root: string): Promise<boolean> {
  const path = join(root, ".env.example");
  if (!(await exists(path))) return false;
  const content = await readFile(path, "utf8");
  return /^PUBLIC_[A-Z0-9_]*PREVIEW/im.test(content);
}

/**
 * Checks that the installed Sanity surface matches the PageSpec integration
 * declaration. It only reads local files; it never talks to the Sanity API.
 */
export async function checkIntegrations(
  options: IntegrationsOptions,
): Promise<IntegrationsResult> {
  const root = resolve(options.root ?? process.cwd());
  const specPath = options.specPath ?? (await findSpec(root)) ?? "PageSpec";

  let packageJson = options.packageJson;
  if (!packageJson) {
    try {
      packageJson = JSON.parse(
        await readFile(join(root, "package.json"), "utf8"),
      ) as PackageJson;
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
  const sanityClientInstalled = hasSanityClient(packageJson);
  const sanityConfigPresent = await hasSanityConfig(root);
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

    if (await envExampleExposesPreviewSecret(root)) {
      errors.push({
        code: "preview_secret_public_prefix",
        message: ".env.example exposes a preview secret with a PUBLIC_ prefix.",
      });
    }
  }

  if (errors.length > 0) {
    return { success: false, warnings: [], sanityEnabled, errors };
  }

  return { success: true, warnings: [], sanityEnabled };
}

async function main(): Promise<void> {
  const root = process.cwd();
  const specPath = await findSpec(root);

  if (!specPath) {
    console.error(
      `[integrations] No PageSpec found. Expected one of: ${SPEC_CANDIDATES.join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }

  const spec = JSON.parse(
    await readFile(join(root, specPath), "utf8"),
  ) as PageSpecLike;
  const result = await checkIntegrations({ root, spec, specPath });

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
