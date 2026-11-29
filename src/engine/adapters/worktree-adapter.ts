export type WorktreeCreateInput = {
  repoId: string;
  name: string;
  baseRef: string;
  branch: string;
};

export type WorktreeCreateResult = {
  worktreePath: string;
  branch: string;
  baseRef: string;
};

export interface WorktreeAdapter {
  create(input: WorktreeCreateInput): Promise<WorktreeCreateResult>;
  remove(worktreePath: string): Promise<void>;
  prune?(): Promise<void>;
}
