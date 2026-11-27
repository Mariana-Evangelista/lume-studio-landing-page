import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  gateFailure,
  handoffFailureSource,
  writeGateReport,
  type GateResult,
} from "../../../../src/mastra/workflows/steps/attempt-gates";

const results: GateResult[] = [
  {
    gate: "lint",
    command: "npm run lint",
    status: "failed",
    summary: "lint failed",
    source: "code",
  },
  {
    gate: "build",
    command: "npm run build",
    status: "failed",
    summary: "build failed",
    source: "engine",
  },
  {
    gate: "seo",
    command: "scanSeo",
    status: "skipped",
    summary: "skipped",
    skippedReason: "build failed",
  },
];

let worktree: string | undefined;

afterEach(async () => {
  if (worktree) {
    await rm(worktree, { recursive: true, force: true });
  }
});

describe("attempt gate reports", () => {
  it("keeps all failures and prioritizes the engine source", () => {
    const failure = gateFailure(results);

    expect(failure?.source).toBe("engine");
    expect(failure?.command).toBe("npm run lint, npm run build");
    expect(failure?.summary).toContain("lint failed");
    expect(failure?.summary).toContain("build failed");
    expect(failure?.summary).not.toContain("skipped");
  });

  it("keeps a blocked handoff as a code failure when code already failed", () => {
    expect(handoffFailureSource(results)).toBe("code");
  });

  it("keeps a blocked handoff as a workflow failure without a code failure", () => {
    expect(
      handoffFailureSource([
        {
          gate: "build",
          command: "npm run build",
          status: "failed",
          summary: "build failed",
          source: "engine",
        },
      ]),
    ).toBe("workflow");
  });

  it("writes the latest report and the round report", async () => {
    worktree = await mkdtemp(join(tmpdir(), "attempt-gates-"));
    const report = {
      attempt: 1,
      round: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      results,
    };

    await writeGateReport(worktree, report);

    await expect(
      readFile(join(worktree, ".workflow", "gate-report.json"), "utf8"),
    ).resolves.toContain('"attempt": 1');
    await expect(
      readFile(join(worktree, ".workflow", "gate-reports", "attempt-1-round-0.json"), "utf8"),
    ).resolves.toContain('"summary": "build failed"');
  });
});
