import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type EnvironmentResult =
  | { success: true; skipped: true; reason: string }
  | { success: true; skipped: false; environment: string; dataset: string }
  | { success: false; skipped: false; errors: string[] };

type PageSpecLike = {
  integrations?: {
    sanity?: {
      datasets?: { development?: string; production?: string } | null;
      dataset?: string;
    } | null;
  } | null;
};

type EnvironmentOptions = {
  root?: string;
  env?: NodeJS.ProcessEnv;
};

function readSpec(raw: string): PageSpecLike {
  return JSON.parse(raw) as PageSpecLike;
}

export async function checkEnvironment(
  options: EnvironmentOptions = {},
): Promise<EnvironmentResult> {
  const root = resolve(options.root ?? process.cwd());
  const env = options.env ?? process.env;
  const environment =
    env.SANITY_ENV ?? env.VERCEL_ENV ?? (env.NODE_ENV === "production" ? "production" : "");

  if (!environment) {
    return { success: true, skipped: true, reason: "No deployment environment detected." };
  }

  let spec: PageSpecLike;
  try {
    spec = readSpec(await readFile(join(root, "page-spec.json"), "utf8"));
  } catch {
    return { success: true, skipped: true, reason: "No page-spec.json to validate." };
  }

  const datasets = spec.integrations?.sanity?.datasets;
  const expected = environment === "production" ? datasets?.production : datasets?.development;

  if (!expected) {
    return { success: true, skipped: true, reason: "No Sanity dataset configuration." };
  }

  const configured = env.SANITY_DATASET ?? env.PUBLIC_SANITY_DATASET;
  const errors: string[] = [];

  if (!configured) {
    errors.push(`SANITY_DATASET is required for the ${environment} environment.`);
  } else if (configured !== expected) {
    errors.push(
      `SANITY_DATASET "${configured}" does not match the ${environment} dataset "${expected}".`,
    );
  }

  if (environment === "production" && !env.SANITY_READ_TOKEN) {
    errors.push("SANITY_READ_TOKEN is required for a production build that reads Sanity.");
  }

  if (errors.length > 0) return { success: false, skipped: false, errors };
  return { success: true, skipped: false, environment, dataset: expected };
}

async function main(): Promise<void> {
  const result = await checkEnvironment();
  if (result.success) {
    console.warn(
      result.skipped
        ? `Environment check skipped: ${result.reason}`
        : `Environment check passed: ${result.environment} uses ${result.dataset}.`,
    );
    return;
  }

  console.error("Environment check failed:");
  for (const error of result.errors) console.error(`  - ${error}`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}
