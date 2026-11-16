export type PullRequestResult = {
  number: number;
  url: string;
  state: "OPEN" | "MERGED" | "CLOSED";
};

export interface PullRequestAdapter {
  create(input: {
    worktreePath: string;
    branch: string;
    baseBranch: string;
    title: string;
    body: string;
  }): Promise<PullRequestResult>;
  getState(input: { worktreePath: string; number: number }): Promise<PullRequestResult>;
}