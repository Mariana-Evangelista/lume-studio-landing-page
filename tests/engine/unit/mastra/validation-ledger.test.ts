import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  failedViewports,
  passedViewports,
  readValidationLedger,
  requiresGlobalConfirmation,
  writeValidationLedger,
} from "../../../../src/mastra/workflows/steps/validation-ledger";

const roots: string[] = [];

async function worktree(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "validation-ledger-"));
  roots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("validation ledger", () => {
  it("returns an empty ledger when the file does not exist", async () => {
    const ledger = await readValidationLedger(await worktree());

    expect(ledger.version).toBe(1);
    expect(ledger.viewports).toEqual({});
    expect(ledger.behavior).toBeUndefined();
  });

  it("round-trips passed and failed viewports", async () => {
    const root = await worktree();
    await writeValidationLedger(root, {
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
      commitSha: "abc123",
      behavior: "passed",
      viewports: {
        tablet: { status: "failed", diffRatio: 0.22, heightDeltaRatio: 0.08 },
        desktop: { status: "passed", diffRatio: 0.02, heightDeltaRatio: 0 },
      },
    });

    const ledger = await readValidationLedger(root);

    expect(ledger.commitSha).toBe("abc123");
    expect(ledger.behavior).toBe("passed");
    expect(failedViewports(ledger)).toEqual(["tablet"]);
    expect(passedViewports(ledger)).toEqual(["desktop"]);
  });

  it("asks for global confirmation only when shared files changed", () => {
    expect(
      requiresGlobalConfirmation(
        ["src/components/sections/hero/index.astro", "src/assets/hero/poster.png"],
        "hero",
      ),
    ).toBe(false);

    for (const file of [
      "src/components/ui/CtaLink.astro",
      "src/layouts/BaseLayout.astro",
      "src/styles/global.css",
      "src/static-data/site-content.ts",
      "src/assets/shared/logo.svg",
    ]) {
      expect(requiresGlobalConfirmation([file], "hero")).toBe(true);
    }

    expect(
      requiresGlobalConfirmation(
        ["tests/project/visual/hero.spec.ts", ".workflow/validation-ledger.json"],
        "hero",
      ),
    ).toBe(false);
  });
});
