export function buildBranchName(projectId: string, changeId: string, taskId: string): string {
  return `lp/${projectId}/${changeId}/${taskId}`;
}
