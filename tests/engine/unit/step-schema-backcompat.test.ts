import { describe, expect, it } from "vitest";
import {
  FinalCheckInputSchema,
  FinalGateSchema,
} from "../../../src/mastra/workflows/steps/loop-steps";
import { OpenPrInputSchema } from "../../../src/mastra/workflows/steps/open-pr-step";

// Runs suspended by builds that predate the `attempts` field persist payloads
// without it. The schemas must accept those payloads so the run can resume.
const finalGatePayload = {
  runId: "run-1",
  worktreePath: "/repo/worktrees/task-1-1",
  branch: "lp/project/change/task-1-1",
  baseBranch: "master",
  sectionId: "global",
  title: "feat(project): task-1-1",
  body: "Change: change\nTask: task-1-1",
  pageSpec: {},
  gateError: "No files were modified on disk.",
  changeId: "change",
  taskId: "task-1-1",
};

const finalCheckPayload = {
  runId: "run-1",
  pageSpec: {},
  projectId: "project",
  changeId: "change",
  taskId: "task-1-1",
  sectionId: "global",
  worktreePath: "/repo/worktrees/task-1-1",
  branch: "lp/project/change/task-1-1",
  baseRef: "origin/master",
  visualTree: {
    viewport: { width: 1440, height: 900 },
    sections: [{ id: "hero", layout: "single-column", elements: ["h1"] }],
  },
  gateError: "No files were modified on disk.",
};

describe("step schemas tolerate legacy payloads without attempts", () => {
  it("defaults FinalGateSchema attempts to 0", () => {
    expect(FinalGateSchema.parse(finalGatePayload).attempts).toBe(0);
  });

  it("defaults final-check input attempts to 0", () => {
    expect(FinalCheckInputSchema.parse(finalCheckPayload).attempts).toBe(0);
  });

  it("defaults open-pr input attempts to 0", () => {
    expect(OpenPrInputSchema.parse(finalGatePayload).attempts).toBe(0);
  });

  it("preserves an attempts value that is present", () => {
    expect(OpenPrInputSchema.parse({ ...finalGatePayload, attempts: 2 }).attempts).toBe(2);
  });
});
