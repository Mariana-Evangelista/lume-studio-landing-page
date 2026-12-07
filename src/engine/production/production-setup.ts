import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { normalizePageSpec } from "../normalizers/page-spec-v2";
import type { PageSpecV2 } from "../schemas/page-spec-v2";

export type ProductionVariant = "no-sanity" | "sanity-manual" | "sanity-auto";

export type ProductionSetup = {
  variant: ProductionVariant;
  projectName: string;
  baseUrl: string;
  productionBranch: string;
  adapter: string;
  githubSecrets: string[];
  githubVariables: string[];
  vercelEnvironment: string[];
  manualSteps: string[];
  commands: string[];
};

function variantOf(spec: PageSpecV2): ProductionVariant {
  if (!spec.integrations.sanity) return "no-sanity";
  return spec.integrations.sanity.publish.mode === "auto" ? "sanity-auto" : "sanity-manual";
}

function variantLabel(variant: ProductionVariant): string {
  if (variant === "sanity-auto") return "Sanity auto publish";
  if (variant === "sanity-manual") return "Sanity manual publish";
  return "No Sanity";
}

function githubSecrets(variant: ProductionVariant): string[] {
  const secrets = ["VERCEL_TOKEN", "VERCEL_ORG_ID", "VERCEL_PROJECT_ID"];
  if (variant === "sanity-auto") secrets.push("DEPLOY_BOT_TOKEN");
  if (variant !== "no-sanity") {
    secrets.push(
      "SANITY_PROJECT_ID",
      "SANITY_DATASET",
      "SANITY_API_VERSION",
      "SANITY_READ_TOKEN",
      "SANITY_WRITE_TOKEN",
    );
  }
  return secrets;
}

function vercelEnvironment(spec: PageSpecV2, variant: ProductionVariant): string[] {
  if (variant === "no-sanity") return [];

  const sanity = spec.integrations.sanity;
  const productionDataset = sanity?.datasets?.production ?? sanity?.dataset ?? "production";
  const environment = [
    "SANITY_ENV=production",
    "SANITY_PROJECT_ID",
    "PUBLIC_SANITY_PROJECT_ID",
    `SANITY_DATASET=${productionDataset}`,
    `PUBLIC_SANITY_DATASET=${productionDataset}`,
    "SANITY_API_VERSION",
    "SANITY_READ_TOKEN",
    "SANITY_WRITE_TOKEN",
    "SANITY_PREVIEW_SECRET",
    "SANITY_STUDIO_URL (optional)",
  ];

  if (variant === "sanity-auto") {
    environment.push("SANITY_PUBLISH_SECRET", "GITHUB_DISPATCH_TOKEN", "GITHUB_REPOSITORY");
  }

  return environment;
}

function manualSteps(spec: PageSpecV2, variant: ProductionVariant): string[] {
  const steps = [
    "Create the Vercel project, link the repository and keep automatic production deployments disabled.",
    "Configure DNS, HTTPS and the www redirect for the production domain.",
    "Create the GitHub environment \"production\" with the required reviewers.",
    "Add every GitHub secret and the DEPLOY_ENABLED repository variable; keep DEPLOY_ENABLED=false until all secrets exist.",
  ];

  if (variant !== "no-sanity") {
    const development = spec.integrations.sanity?.datasets?.development ?? "develop";
    const production = spec.integrations.sanity?.datasets?.production ?? "production";
    steps.push(
      `Create the Sanity datasets "${development}" and "${production}", the read/write tokens and CORS for http://localhost:4321, http://localhost:4322 and the production domain.`,
      "Add the Studio members and run npm run sanity:seed:production once before enabling the deploy switch.",
    );
  }

  if (variant === "sanity-manual") {
    steps.push(
      "Promote approved copy and media through a content PR, then run the deploy from Actions -> deploy -> Run workflow.",
    );
  }

  if (variant === "sanity-auto") {
    steps.push(
      "Point the Sanity publish webhook at the relay route with SANITY_PUBLISH_SECRET.",
      "Set GITHUB_DISPATCH_TOKEN and GITHUB_REPOSITORY in Vercel so the relay can dispatch the deploy.",
    );
  }

  steps.push(
    "Set DEPLOY_ENABLED=true only after every secret exists, then run Actions -> deploy -> Run workflow or publish in the Studio when auto publish is enabled.",
  );
  return steps;
}

function commands(variant: ProductionVariant): string[] {
  const list = ["npm run check:environment", "npm run check:pipeline"];
  if (variant !== "no-sanity") {
    list.push("npm run sanity:media:check", "npm run sanity:seed:production");
  }
  if (variant === "sanity-auto") list.push("npm run sanity:baseline:check");
  return list;
}

export function buildProductionSetup(spec: PageSpecV2): ProductionSetup {
  const variant = variantOf(spec);
  return {
    variant,
    projectName: spec.project.name,
    baseUrl: spec.project.baseUrl ?? "not configured",
    productionBranch: spec.deployment.productionBranch ?? "not configured",
    adapter: spec.deployment.adapter ?? "not configured",
    githubSecrets: githubSecrets(variant),
    githubVariables: ["DEPLOY_ENABLED=false"],
    vercelEnvironment: vercelEnvironment(spec, variant),
    manualSteps: manualSteps(spec, variant),
    commands: commands(variant),
  };
}

export async function readProductionSetup(root: string): Promise<ProductionSetup | undefined> {
  try {
    const raw = JSON.parse(await readFile(join(root, "page-spec.json"), "utf8")) as unknown;
    const normalized = normalizePageSpec(raw);
    return normalized.success ? buildProductionSetup(normalized.data) : undefined;
  } catch {
    return undefined;
  }
}

function list(title: string, entries: readonly string[]): string[] {
  return entries.length > 0 ? [title, ...entries.map((entry) => `  - ${entry}`)] : [title, "  - none"];
}

export function formatProductionSetup(setup: ProductionSetup): string[] {
  return [
    "",
    "Production setup",
    "================",
    `Project: ${setup.projectName} (${setup.baseUrl})`,
    `Variant: ${variantLabel(setup.variant)}`,
    `Production branch: ${setup.productionBranch}`,
    `Deployment adapter: ${setup.adapter}`,
    "",
    "The deploy workflow never runs on push. Pushes run only ci.yml.",
    "DEPLOY_ENABLED is a repository variable and stays false until every secret below exists.",
    "",
    ...list("GitHub Actions secrets", setup.githubSecrets),
    "",
    ...list("GitHub repository variables", setup.githubVariables),
    "",
    ...list("Vercel environment variables", setup.vercelEnvironment),
    "",
    "Manual steps",
    ...setup.manualSteps.map((step, index) => `  ${index + 1}. ${step}`),
    "",
    ...list("Validation commands", setup.commands),
    "",
    "The engine does not deploy. It only prints this checklist.",
  ];
}
