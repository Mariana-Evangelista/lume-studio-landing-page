import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { rm } from "node:fs/promises";

import { PHASE_2_IDENTITY, PHASE_2_BRANCH, PHASE_2_BASE_REF } from "../fixtures/phase-2/identity";
import { TaskRunRepository } from "../../../src/engine/persistence/task-run-repository";

const TEST_DB = "data/test-task-runs.db";

describe("TaskRunRepository", () => {
  let repo: TaskRunRepository;

  const createRun = (status: "validated" | "worktree-created" = "validated") => {
    const runId = crypto.randomUUID();
    const now = new Date().toISOString();

    repo.create({
      runId,
      ...PHASE_2_IDENTITY,
      taskTitle: "Header Section",
      taskDescription: "Implement the header",
      sectionId: "header",
      branch: PHASE_2_BRANCH,
      worktreePath: "worktrees/fake",
      baseRef: PHASE_2_BASE_REF,
      status,
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    return runId;
  };

  beforeAll(async () => {
    await rm(TEST_DB, { force: true });
    repo = new TaskRunRepository(TEST_DB);
  });

  afterAll(async () => {
    repo.close();
    await rm(TEST_DB, { force: true });
  });

  it("transitions between valid states", () => {
    const runId = createRun();

    repo.updateStatus(runId, "awaiting-review");
    expect(repo.findById(runId)?.status).toBe("awaiting-review");
  });

  it("persists attempt progress without changing the lifecycle status", () => {
    const runId = createRun();

    repo.update(runId, {
      attempts: 2,
      commitSha: "abc123",
      lastError: "gate failed",
    });

    const run = repo.findById(runId);
    expect(run?.status).toBe("validated");
    expect(run?.attempts).toBe(2);
    expect(run?.commitSha).toBe("abc123");
    expect(run?.lastError).toBe("gate failed");
  });

  it("clears the last error when an attempt succeeds", () => {
    const runId = createRun();

    repo.update(runId, { attempts: 1, lastError: "gate failed" });
    repo.update(runId, { attempts: 2, lastError: null });

    const run = repo.findById(runId);
    expect(run?.attempts).toBe(2);
    expect(run?.lastError).toBeUndefined();
  });

  it("persists the failure source and the full attempt history", () => {
    const runId = createRun();
    const history = [
      {
        gate: "handoff",
        summary: "handoff.json was not written.",
        artifacts: [],
        source: "workflow" as const,
        attempt: 1,
        recordedAt: "2026-11-26T10:00:00.000Z",
      },
      {
        gate: "implement",
        command: "npm run lint",
        summary: "Unexpected any.",
        artifacts: [],
        source: "code" as const,
        attempt: 2,
        recordedAt: "2026-11-26T10:05:00.000Z",
      },
    ];

    repo.update(runId, {
      attempts: 2,
      lastError: "Unexpected any.",
      failureSource: "code",
      failureHistory: history,
    });

    const run = repo.findById(runId);
    expect(run?.failureSource).toBe("code");
    expect(run?.failureHistory).toEqual(history);
  });

  it("clears the failure source and history when an attempt succeeds", () => {
    const runId = createRun();

    repo.update(runId, {
      attempts: 1,
      lastError: "failed",
      failureSource: "code",
      failureHistory: [
        {
          gate: "implement",
          summary: "failed",
          artifacts: [],
          source: "code",
        },
      ],
    });
    repo.update(runId, {
      attempts: 2,
      lastError: null,
      failureSource: null,
      failureHistory: null,
    });

    const run = repo.findById(runId);
    expect(run?.failureSource).toBeUndefined();
    expect(run?.failureHistory).toBeUndefined();
  });
});
