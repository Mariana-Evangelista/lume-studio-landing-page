import { access, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

export type PageSpecLike = {
  integrations?: {
    sanity?: unknown;
  };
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
const SPEC_CANDIDATES = ["page-spec.v2.example.json", "page-spec.json"];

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
