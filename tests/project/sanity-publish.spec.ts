import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { buildDeploymentStatus } from "../../src/sanity/cli/deploy-status";
import { isDeploymentRunActive } from "../../src/sanity/status";
import { isBlockedDocumentAction } from "../../src/sanity/studio/document-actions";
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

test.describe("development run lock", () => {
  const now = Date.parse("2026-01-01T00:10:00.000Z");

  test("blocks a fresh pending run", () => {
    expect(
      isDeploymentRunActive({ status: "testing", updatedAt: "2026-01-01T00:09:00.000Z" }, now),
    ).toBe(true);
  });

  test("allows terminal, stale and untimestamped runs", () => {
    expect(
      isDeploymentRunActive({ status: "tested", updatedAt: "2026-01-01T00:09:00.000Z" }, now),
    ).toBe(false);
    expect(
      isDeploymentRunActive({ status: "testing", updatedAt: "2025-12-31T23:50:00.000Z" }, now),
    ).toBe(false);
    expect(isDeploymentRunActive({ status: "testing", updatedAt: "" }, now)).toBe(false);
  });
});

test.describe("development publish action", () => {
  async function config(): Promise<string> {
    return readFile(join(process.cwd(), "sanity.config.ts"), "utf8");
  }

  async function action(): Promise<string> {
    return readFile(join(process.cwd(), "src/sanity/studio/dev-publish-action.tsx"), "utf8");
  }

  test("replaces the built-in publish action only on localhost", async () => {
    const source = await config();

    expect(source).toContain("devPublishAction");
    expect(source).toContain('action.action !== "publish"');
    expect(source).toContain("localhost");
  });

  test("disables content releases and scheduling", async () => {
    const source = await config();

    expect(source).toContain("releases: { enabled: false }");
    expect(source).toContain("scheduledDrafts: { enabled: false }");
    expect(source).toContain("scheduledPublishing: { enabled: false }");
  });

  test("publishes the document before calling the relay and shows live steps", async () => {
    const source = await action();

    expect(source).toContain("useDocumentOperation");
    expect(source).toContain("publish.execute()");
    expect(source.indexOf("publish.execute()")).toBeLessThan(source.indexOf("fetch(RELAY_PATH"));
    expect(source).toContain("onUpdate");
    expect(source).not.toContain("--drafts");
  });
});

test.describe("studio protections", () => {
  async function config(): Promise<string> {
    return readFile(join(process.cwd(), "sanity.config.ts"), "utf8");
  }

  test("blocks document creation and destructive actions", async () => {
    const source = await config();

    expect(source).toContain("singletons");
    expect(source).toContain("newDocumentOptions");
    expect(source).toContain("isBlockedDocumentAction");
    expect(source).toContain("publish-status");
    expect(source).toContain("PublishStatusTool");
  });

  test("hides the create button only on the admin route", async () => {
    const stylesheet = await readFile(join(process.cwd(), "sanity.studio.css"), "utf8");
    const admin = await readFile(join(process.cwd(), "src/pages/admin/index.astro"), "utf8");

    expect(stylesheet).toContain('[data-testid="new-document-button"]');
    expect(admin).toContain("sanity.studio.css");
  });

  test("renders a compact progress view without deploy or run links", async () => {
    const summary = await readFile(
      join(process.cwd(), "src/sanity/studio/status-summary.tsx"),
      "utf8",
    );

    expect(summary).toContain("PublishProgressCircle");
    expect(summary).toContain("Open public site");
    expect(summary).toContain("Started:");
    expect(summary).toContain("Finished:");
    expect(summary).not.toContain("deployUrl");
    expect(summary).not.toContain("runUrl");
  });

  test("ends manual production publishing with the content PR message", async () => {
    const action = await readFile(
      join(process.cwd(), "src/sanity/studio/production-publish-action.tsx"),
      "utf8",
    );
    const progress = await readFile(
      join(process.cwd(), "src/sanity/studio/publish-progress.tsx"),
      "utf8",
    );

    expect(action).toContain("SANITY_PUBLISH_MODE");
    expect(progress).toContain("Published. Waiting for the content PR.");
  });

  test("registers a persistent publish status tool", async () => {
    const tool = await readFile(
      join(process.cwd(), "src/sanity/studio/publish-status-tool.tsx"),
      "utf8",
    );

    expect(tool).toContain("DeploymentStatusBanner");
  });

  test("renders the refresh control as a spaced Sanity UI button", async () => {
    const banner = await readFile(
      join(process.cwd(), "src/sanity/studio/deployment-status-banner.tsx"),
      "utf8",
    );

    expect(banner).toContain("Button");
    expect(banner).toContain("RefreshIcon");
    expect(banner).toContain("Stack gap");
    expect(banner).toContain("disabled");
  });

  test("keeps discard changes and blocks destructive actions", () => {
    expect(isBlockedDocumentAction("delete")).toBe(true);
    expect(isBlockedDocumentAction("unpublish")).toBe(true);
    expect(isBlockedDocumentAction("unpublishVersion")).toBe(true);
    expect(isBlockedDocumentAction("duplicate")).toBe(true);
    expect(isBlockedDocumentAction("discardChanges")).toBe(false);
    expect(isBlockedDocumentAction("publish")).toBe(false);
    expect(isBlockedDocumentAction(undefined)).toBe(false);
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
