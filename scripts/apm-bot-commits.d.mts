type PullCommit = {
  sha: string;
  commit: {
    author: { email: string } | null;
    committer: { email: string } | null;
    verification: { verified: boolean; reason: string } | null;
  };
  committer: { login: string } | null;
};

type BotScope = { email: string; paths: string[] };

export function forgedCommits(
  botEmails: string[],
  commits: PullCommit[],
): string[];

export function incompleteList(
  expected: unknown,
  commits: unknown[],
): string | null;

export function strayCommits(
  scopes: BotScope[],
  commits: PullCommit[],
  filesOf: (sha: string) => string[],
): string[];

export function commitFiles(pages: unknown): string[];
