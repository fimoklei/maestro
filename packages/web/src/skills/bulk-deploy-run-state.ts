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
      /** The Global folders, each skill as the last write that covers it read it. */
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
    ? { ...run, latest: readOver(run.latest, report) }
    : run;
}

function readOver(before: WriteReport | null, report: WriteReport) {
  if (before === null) return report;
  return {
    ...report,
    places: report.places.map((place) => {
      const read = new Set(place.skills.map((skill) => skill.name));
      const unread = before.places
        .filter(({ tool, path }) => tool === place.tool && path === place.path)
        .flatMap(({ skills }) => skills)
        .filter((skill) => !read.has(skill.name));
      return { ...place, skills: [...place.skills, ...unread] };
    }),
  };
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
