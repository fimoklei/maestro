export function normalizeHome(text: string, home: string): string;

export function markRows(
  readme: string,
  verdicts: ReadonlyMap<string, string>,
): string;

export function verdict(capture: {
  text: string;
  exit: number | null;
  expectedExit: number | undefined;
  /** The committed fixture; null when none exists yet. */
  committed: string | null;
}): "new" | "throttled" | "exit-mismatch" | "same" | "differs";

export const caseNames: readonly string[];

export interface Sandbox {
  home: string;
  repo: string;
  neutral: string;
  cwd: string;
  env(columns?: number): Record<string, string | undefined>;
  apm(args: string[], extraEnv?: Record<string, string>): Promise<void>;
}

export function sandbox(root: string): Sandbox;

export function capture(
  box: Sandbox,
  row: {
    capture: string[];
    columns?: number;
    streams?: "out" | "err";
    env?: (box: Sandbox) => Record<string, string>;
  },
  file: string,
): Promise<{ text: string; exit: number | null }>;

export function sandboxChains<Row extends { sameSandbox?: boolean }>(
  rows: readonly Row[],
): Row[][];

export function inParallel<Item, Result>(
  items: readonly Item[],
  limit: number,
  work: (item: Item) => Promise<Result>,
): Promise<Result[]>;

export function recordedExits(readme: string): Map<string, number>;

export function withExits(
  readme: string,
  exits: ReadonlyMap<string, number>,
): string;

export function exitChanges(
  before: string,
  after: string,
): { name: string; from: number; to: number }[];

export function refreshedExits(
  verdicts: ReadonlyMap<string, string>,
  exits: ReadonlyMap<string, number | null>,
): Map<string, number>;
