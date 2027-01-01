import type { IdentityDecision } from "./smoke-ready.mjs";
import type { TableFitReport } from "./table-fit.mjs";

export interface SmokeResult {
  outcome: "passed" | "failed" | "could not run";
  exitCode: 0 | 1 | 2;
  reason: string;
}

export function couldNotRun(reason: string): SmokeResult;

export function cockpitResult(identity: IdentityDecision): SmokeResult;

export function fitResult(
  fit: TableFitReport & { measured: number; bars: string[] },
): SmokeResult;
