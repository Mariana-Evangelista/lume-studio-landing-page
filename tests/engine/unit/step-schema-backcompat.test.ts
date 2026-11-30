import { describe, expect, it } from "vitest";
import {
  FinalCheckInputSchema,
  FinalGateSchema,
} from "../../../src/mastra/workflows/steps/loop-steps";
import { OpenPrInputSchema } from "../../../src/mastra/workflows/steps/open-pr-step";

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

  it("defaults the failure history to an empty list", () => {
    expect(FinalGateSchema.parse(finalGatePayload).gateErrors).toEqual([]);
    expect(FinalCheckInputSchema.parse(finalCheckPayload).gateErrors).toEqual([]);
    expect(OpenPrInputSchema.parse(finalGatePayload).gateErrors).toEqual([]);
  });

  it("keeps the failure source optional for legacy payloads", () => {
    expect(FinalGateSchema.parse(finalGatePayload).failureSource).toBeUndefined();
    expect(FinalCheckInputSchema.parse(finalCheckPayload).failureSource).toBeUndefined();
    expect(OpenPrInputSchema.parse(finalGatePayload).failureSource).toBeUndefined();
  });

  it("preserves an attempts value that is present", () => {
    expect(OpenPrInputSchema.parse({ ...finalGatePayload, attempts: 2 }).attempts).toBe(2);
  });

  it("preserves a retryable startup failure on the open-pr input", () => {
    expect(OpenPrInputSchema.parse({ ...finalGatePayload, retryable: true }).retryable).toBe(true);
  });
});
