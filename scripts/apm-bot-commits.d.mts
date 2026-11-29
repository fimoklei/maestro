type PullCommit = {
  sha: string;
  commit: {
    author: { email: string } | null;
    committer: { email: string } | null;
    verification: { verified: boolean; reason: string } | null;
  };
  committer: { login: string } | null;
};

export function forgedCommits(
  botEmails: string[],
  commits: PullCommit[],
): string[];
