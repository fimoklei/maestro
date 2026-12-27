type Person = { email?: string | null } | null;

type PullCommit = {
  sha: string;
  commit: {
    author?: Person;
    committer?: Person;
    verification?: { verified: boolean; reason: string } | null;
  };
  committer?: { login: string } | null;
};

type BotScope = { email: string; paths: string[]; readmeRange: boolean };

export function forgedCommits(
  botEmails: string[],
  commits: PullCommit[],
): string[];

export function pullCommits(pages: unknown): PullCommit[];

export function incompleteList(
  expected: unknown,
  commits: unknown[],
): string | null;

export function strayCommits(
  scopes: BotScope[],
  commits: PullCommit[],
  filesOf: (sha: string) => string[],
  movesOnlyRange: (sha: string) => boolean,
): string[];

export function commitFiles(pages: unknown): string[];

export function movesOnlyReadmeRange(pages: unknown): boolean;
