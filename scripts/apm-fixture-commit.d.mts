export function committedOid(answer: unknown): string;

export function fileChanges(
  staged: string,
  read: (path: string) => string,
): {
  additions: { path: string; contents: string }[];
  deletions: { path: string }[];
} | null;
