export function adaptBranch(pull: {
  author: string;
  labels: string[];
  version: string;
  heldLabel: string;
}): string | null;

export function adaptChanges(
  raw: string,
  read: (path: string) => string,
): {
  additions: { path: string; contents: string }[];
  deletions: { path: string }[];
} | null;

export function withCeiling(text: string, version: string): string;

export function keepsRange(main: string, after: string, version: string): void;

export function keepsReadme(
  main: string,
  after: string,
  range: { floor: string; ceiling: string },
): void;

export function keepsCaptures(
  fixtures: { name: string; contents: string }[],
  capture: (name: string) => string | null,
): void;

export function evidenceMarkdown(
  fixtures: {
    name: string;
    diff: string;
    exit?: { from: number; to: number };
  }[],
): string;

export function briefFor(
  template: string,
  env: Record<string, string | undefined>,
): string;

export function openApmIssues(listed: unknown): string;

export function pullBody(parts: {
  version: string;
  summary: string;
  evidence: string;
  runUrl: string;
  bump: number;
}): string;
