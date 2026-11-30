const WORKFLOW_STATE_PATH =
  /^openspec\/changes\/[^/]+\/(?:tasks\.json|tasks\.md|\.openspec\.yaml)$/;
const WORKFLOW_ARCHIVE_PATH = /^openspec\/changes\/archive\//;
const WORKFLOW_SPEC_PATH = /^openspec\/specs\//;

export function normalizeGitPath(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\//, "").replace(/^\/+/, "");
}

export function isWorkflowStatePath(value: string): boolean {
  return WORKFLOW_STATE_PATH.test(normalizeGitPath(value));
}

export function isWorkflowOwnedPath(value: string): boolean {
  const path = normalizeGitPath(value);
  return (
    isWorkflowStatePath(path) || WORKFLOW_ARCHIVE_PATH.test(path) || WORKFLOW_SPEC_PATH.test(path)
  );
}
