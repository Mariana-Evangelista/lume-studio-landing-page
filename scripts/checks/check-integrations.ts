import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

type PageSpecLike = {
  integrations?: {
    sanity?: unknown;
  };
};

const SANITY_CLIENT = "@sanity/client";
const SPEC_CANDIDATES = ["page-spec.v2.example.json", "page-spec.json"];

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

async function findSpec(): Promise<string | undefined> {
  for (const candidate of SPEC_CANDIDATES) {
    if (await exists(candidate)) return candidate;
  }
  return undefined;
}

async function hasSanityConfig(): Promise<boolean> {
  if (await exists(join(process.cwd(), "src", "sanity"))) return true;

  const entries = await readdir(process.cwd(), { withFileTypes: true });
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

async function main(): Promise<void> {
  const specPath = await findSpec();

  if (!specPath) {
    console.error(
      `[integrations] No PageSpec found. Expected one of: ${SPEC_CANDIDATES.join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }

  const spec = JSON.parse(await readFile(specPath, "utf8")) as PageSpecLike;
  const packageJson = JSON.parse(
    await readFile("package.json", "utf8"),
  ) as PackageJson;

  const sanityEnabled = Boolean(spec.integrations?.sanity);
  const sanityClientInstalled = hasSanityClient(packageJson);
  const sanityConfigPresent = await hasSanityConfig();

  const errors: string[] = [];

  if (sanityEnabled && !sanityClientInstalled) {
    errors.push(
      `Sanity is enabled in ${specPath} but ${SANITY_CLIENT} is missing from package.json.`,
    );
  }

  if (!sanityEnabled && sanityClientInstalled) {
    errors.push(
      `Sanity is not enabled in ${specPath} but ${SANITY_CLIENT} is installed.`,
    );
  }

  if (!sanityEnabled && sanityConfigPresent) {
    errors.push(
      `Sanity is not enabled in ${specPath} but a Sanity config or src/sanity/ exists.`,
    );
  }

  if (errors.length > 0) {
    for (const error of errors) console.error(`[integrations] ${error}`);
    process.exitCode = 1;
    return;
  }

  console.warn(
    `✅ Integrations match ${specPath} (Sanity ${sanityEnabled ? "enabled" : "disabled"}).`,
  );
}

main().catch((error: unknown) => {
  console.error(`[integrations] ${(error as Error).message}`);
  process.exitCode = 1;
});
