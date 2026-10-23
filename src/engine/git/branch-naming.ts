export function buildBranchName(projectId: string, changeId: string, taskId: string): string {
  return `lp/${projectId}/${changeId}/${taskId}`;
}

export function buildCommitMessage(
  projectId: string, changeId: string, taskId: string, summary: string,
): string {
  return `lp(${projectId}/${changeId}/${taskId}): ${summary}`;
}