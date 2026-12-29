import type { Capture } from "./apm-record.mjs";
import type { QuotaCheck } from "./github-quota.mjs";

export const RECORDING_CODE: readonly string[];

export function cacheKey(of: {
  version: string;
  repoRoot: string;
  pull: string;
}): string;

export function obtainRecording(options: {
  version: string;
  file: string | null;
  repoRoot: string;
  record: () => Promise<Capture[]>;
}): Promise<
  | { status: "recorded" | "reused"; recording: Capture[] }
  | { status: "quota-short"; quota: QuotaCheck }
>;
