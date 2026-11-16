import { buildBranchName } from "../../../../src/engine/git/branch-naming";

export const PHASE_2_IDENTITY = {
  projectId: "acme-saas",
  changeId: "add-acme-landing",
  taskId: "task-1-1",
} as const;

export const PHASE_2_BRANCH = buildBranchName(
  PHASE_2_IDENTITY.projectId,
  PHASE_2_IDENTITY.changeId,
  PHASE_2_IDENTITY.taskId,
);

export const PHASE_2_BASE_REF = "master";