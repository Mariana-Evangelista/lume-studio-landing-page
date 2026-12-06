import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { buildDeploymentStatus } from "../../src/sanity/cli/deploy-status";
import { isPublishAuthorized, resolvePublishMode } from "../../src/pages/api/sanity/publish";

const BASE = {
  hostname: "acme.com",
  nodeEnv: "production",
  sanityEnv: "production",
};

test.describe("sanity publish routing", () => {
  test("serves publication through the deploy pipeline on production", () => {
    expect(resolvePublishMode(BASE)).toBe("deploy");
  });

  test("runs the test pipeline on localhost and loopback", () => {
    expect(resolvePublishMode({ ...BASE, hostname: "localhost" })).toBe("test");
    expect(resolvePublishMode({ ...BASE, hostname: "127.0.0.1" })).toBe("test");
  });

  test("runs the test pipeline on a development dataset or build", () => {
    expect(resolvePublishMode({ ...BASE, sanityEnv: "development" })).toBe("test");
    expect(resolvePublishMode({ ...BASE, nodeEnv: "development" })).toBe("test");
  });

  test("requires an exact secret for a production publication", () => {
    expect(isPublishAuthorized("secret", "secret")).toBe(true);
    expect(isPublishAuthorized("other", "secret")).toBe(false);
    expect(isPublishAuthorized("secret", undefined)).toBe(false);
    expect(isPublishAuthorized("", "")).toBe(false);
  });
});

test.describe("sanity deployment status", () => {
  test("records the deployed revision only after promotion", () => {
    const document = buildDeploymentStatus({
      status: "deployed",
      rev: "rev-1",
      deployUrl: "https://acme.com",
      runUrl: "https://github.com/acme/site/actions/runs/1",
      now: "2026-01-01T00:00:00.000Z",
    });

    expect(document).toMatchObject({
      status: "deployed",
      documentRev: "rev-1",
      requestedRev: "rev-1",
      deployedRev: "rev-1",
      deployUrl: "https://acme.com",
      runUrl: "https://github.com/acme/site/actions/runs/1",
      failureReason: "",
    });
  });

  test("keeps the deployed revision empty on failure", () => {
    const document = buildDeploymentStatus({
      status: "failed",
      rev: "rev-2",
      failureReason: "deploy failed",
      now: "2026-01-01T00:00:00.000Z",
    });

    expect(document).toMatchObject({
      status: "failed",
      deployedRev: "",
      failureReason: "deploy failed",
    });
  });

  test("records a disabled deployment without a revision", () => {
    const document = buildDeploymentStatus({
      status: "disabled",
      rev: "rev-3",
      now: "2026-01-01T00:00:00.000Z",
    });

    expect(document).toMatchObject({ status: "disabled", deployedRev: "" });
  });
});

test.describe("sanity deploy workflow", () => {
  async function workflow(): Promise<string> {
    return readFile(join(process.cwd(), ".github", "workflows", "deploy.yml"), "utf8");
  }

  test("promotes copy and checks media before the build", async () => {
    const source = await workflow();

    expect(source).toMatch(/sanity:content:pull[^\n]*--force[^\n]*--strict/);
    expect(source).toContain("npm run sanity:media:check");
  });

  test("uses a preview deployment and promotes it after the smoke test", async () => {
    const source = await workflow();

    expect(source).toContain("npx vercel deploy --prebuilt");
    expect(source).toContain("npx vercel promote");
    expect(source).toContain("npx vercel inspect --wait");
  });

  test("commits promoted content with the bot token and skips CI", async () => {
    const source = await workflow();

    expect(source).toContain("DEPLOY_BOT_TOKEN");
    expect(source).toContain("[skip ci]");
    expect(source).toContain("chore(sanity): publish");
  });

  test("skips the deploy and records a disabled status while DEPLOY_ENABLED is not true", async () => {
    const source = await workflow();

    expect(source).not.toMatch(/^\s*push:/m);
    expect(source).toContain("vars.DEPLOY_ENABLED");
    expect(source).toContain("--status disabled");
  });
});
