export type Capture =
  | { name: string; text: string; exit: number | null; error?: undefined }
  | { name: string; error: string; text?: undefined; exit?: undefined };

export function normalizeHome(text: string, home: string): string;

export function apmVersion(): string;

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
