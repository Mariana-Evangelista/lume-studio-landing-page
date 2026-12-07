import { describe, expect, it } from "vitest";
import { normalizePageSpec } from "../../../src/engine/normalizers/page-spec-v2";
import {
  buildProductionSetup,
  formatProductionSetup,
} from "../../../src/engine/production/production-setup";
import type { PageSpecV2 } from "../../../src/engine/schemas";
import single from "../fixtures/page-spec-v2/valid-single-locale.json" with { type: "json" };

function specWith(integrations: PageSpecV2["integrations"]): PageSpecV2 {
  const normalized = normalizePageSpec(single);
  if (!normalized.success) throw new Error("fixture should be valid");

  return {
    ...normalized.data,
    integrations,
    deployment: {
      ...normalized.data.deployment,
      pipeline: "github-actions",
      productionBranch: "main",
      adapter: "vercel",
    },
  };
}

function sanitySpec(mode: "manual" | "auto"): PageSpecV2["integrations"] {
  return {
    sanity: {
      projectId: "fixture",
      dataset: "production",
      apiVersion: "2026-01-01",
      readTokenEnv: "SANITY_READ_TOKEN",
      writeTokenEnv: "SANITY_WRITE_TOKEN",
      previewSecretEnv: "SANITY_PREVIEW_SECRET",
      publicContent: "code",
      releases: false,
      publish: {
        mode,
        relayRoute: "/api/sanity/publish",
        statusDocument: "deploymentStatus",
        dev: { mode: "test", runner: "local" },
      },
      datasets: { development: "develop", production: "production" },
      media: { video: false },
      preview: { mode: "on-demand", route: "/preview" },
    },
  };
}

describe("buildProductionSetup", () => {
  it("lists only Vercel and GitHub secrets without Sanity", () => {
    const setup = buildProductionSetup(specWith({}));

    expect(setup.variant).toBe("no-sanity");
    expect(setup.githubSecrets).toEqual([
      "VERCEL_TOKEN",
      "VERCEL_ORG_ID",
      "VERCEL_PROJECT_ID",
    ]);
    expect(setup.vercelEnvironment).toEqual([]);
    expect(setup.commands).not.toContain("npm run sanity:seed:production");
  });

  it("lists the manual Sanity environment without relay or bot secrets", () => {
    const setup = buildProductionSetup(specWith(sanitySpec("manual")));

    expect(setup.variant).toBe("sanity-manual");
    expect(setup.githubSecrets).toContain("SANITY_READ_TOKEN");
    expect(setup.githubSecrets).toContain("SANITY_WRITE_TOKEN");
    expect(setup.githubSecrets).not.toContain("DEPLOY_BOT_TOKEN");
    expect(setup.vercelEnvironment).toContain("SANITY_DATASET=production");
    expect(setup.vercelEnvironment).not.toContain("SANITY_PUBLISH_SECRET");
  });

  it("lists the relay and bot requirements for auto publish", () => {
    const setup = buildProductionSetup(specWith(sanitySpec("auto")));

    expect(setup.variant).toBe("sanity-auto");
    expect(setup.githubSecrets).toContain("DEPLOY_BOT_TOKEN");
    expect(setup.vercelEnvironment).toContain("SANITY_PUBLISH_SECRET");
    expect(setup.vercelEnvironment).toContain("GITHUB_DISPATCH_TOKEN");
    expect(setup.commands).toContain("npm run sanity:baseline:check");
  });

  it("formats the checklist without exposing secret values", () => {
    const setup = buildProductionSetup(specWith(sanitySpec("auto")));
    const output = formatProductionSetup(setup).join("\n");

    expect(output).toContain("Production setup");
    expect(output).toContain("DEPLOY_ENABLED=false");
    expect(output).toContain("Actions -> deploy -> Run workflow");
    expect(output).not.toContain("SECRET_VALUE");
  });
});
