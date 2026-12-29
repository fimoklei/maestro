import type { Capture } from "./apm-record.mjs";
import type { QuotaCheck } from "./github-quota.mjs";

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

export function judge(
  recording: readonly Capture[],
  against: {
    committed: (name: string) => string | null;
    exits: ReadonlyMap<string, number>;
  },
): { name: string; result: string; exit: number | null }[];

export function captureAll(
  repoRoot: string,
  names: readonly string[],
  recordingFile: string | null,
): Promise<
  | {
      status: "captured";
      verdicts: Map<string, string>;
      exits: Map<string, number | null>;
      outDir: string;
    }
  | { status: "quota-short"; quota: QuotaCheck }
>;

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
