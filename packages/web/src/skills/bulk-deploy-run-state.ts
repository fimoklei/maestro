import type { WriteReport } from "@maestro/core";
import type { BulkDeployPlan } from "./plan-bulk-deploy";

/** A skill at the release a run deployed. */
export type SkillRelease = { name: string; version: string };

/** Where Deploy skills stands once a target is chosen. */
export type BulkDeployRunState =
  | { phase: "choosing" }
  | {
      phase: "ran";
      plan: BulkDeployPlan;
      /** The Attention rows Deploy again has since deployed: they read as Deployed. */
      redeployed: SkillRelease[];
      /** The Global folders as the last write after the run read them back. */
      latest: WriteReport | null;
    }
  | {
      /** Update target takes the dialog's place, priced with this skill (#955). */
      phase: "updating";
      add: string;
    };

export const ranWith = (plan: BulkDeployPlan): BulkDeployRunState => ({
  phase: "ran",
  plan,
  redeployed: [],
  latest: null,
});

export function readBackIn<Run extends BulkDeployRunState>(
  run: Run,
  report: WriteReport | undefined,
): Run {
  return run.phase === "ran" && report !== undefined
    ? { ...run, latest: report }
    : run;
}

// A row's Deploy again that lands once the run is left changes nothing.
export function redeployedIn(
  run: BulkDeployRunState,
  row: SkillRelease,
  report: WriteReport | undefined,
): BulkDeployRunState {
  if (run.phase !== "ran") return run;
  return {
    ...readBackIn(run, report),
    redeployed: [...run.redeployed, row],
  };
}
