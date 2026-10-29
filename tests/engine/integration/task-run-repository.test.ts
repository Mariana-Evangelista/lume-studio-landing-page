import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { rm } from "node:fs/promises";

import {
  PHASE_2_IDENTITY,
  PHASE_2_BRANCH,
  PHASE_2_BASE_REF,
} from "../fixtures/phase-2/identity";
import { TaskRunRepository } from "../../../src/engine/persistence/task-run-repository";

const TEST_DB = "data/test-task-runs.db";

describe("TaskRunRepository", () => {
  let repo: TaskRunRepository;

  beforeAll(async () => {
    await rm(TEST_DB, { force: true });
    repo = new TaskRunRepository(TEST_DB);
  });

  afterAll(async () => {
    repo.close();   
    await rm(TEST_DB, { force: true });
  });

  it("transitions between valid states", () => {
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
      status: "validated",
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    repo.updateStatus(runId, "awaiting-review");
    expect(repo.findById(runId)?.status).toBe("awaiting-review");
  });
});