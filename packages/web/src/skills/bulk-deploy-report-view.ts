import type {
  BulkDeployReport,
  GlobalFolderState,
  WriteReport,
} from "@maestro/core";
import type { FoldLine } from "../ui/fold-list";
import type { SkillRelease } from "./bulk-deploy-run-state";
import { type HeldDeployView, heldDeployView } from "./held-deploy-view";
import { BULK_DEPLOY_NO_ANSWER, bulkDeployReportHeading } from "./skills-copy";
import { landedByRetry, writtenToLines } from "./written-to-view";

export type BulkDeployReportView =
  | {
      tone: "ran";
      targetLabel: string;
      heading: string;
      deployed: SkillRelease[];
      skipped: string[];
      attention: BulkDeployReport["attention"];
      failed: BulkDeployReport["failed"];
      writtenTo: FoldLine[] | null;
      stoppedHalfway: boolean;
      retry: boolean;
      hold: HeldDeployView | null;
    }
  | {
      tone: "error";
      targetLabel: string;
      message: string;
    };

export function bulkDeployReportView(input: {
  report: BulkDeployReport;
  globalFolders: readonly GlobalFolderState[];
  skippedClean: string[];
  redeployed: SkillRelease[];
  retried: WriteReport | null;
  landedByRetry: { release: string; landed: readonly string[] } | null;
  reread: WriteReport | null;
  targetLabel: string;
  requestFailed: boolean;
  heldRun: BulkDeployReport | null;
}): BulkDeployReportView {
  const { report, skippedClean, redeployed, targetLabel } = input;

  if (input.requestFailed) {
    return {
      tone: "error",
      targetLabel,
      message: BULK_DEPLOY_NO_ANSWER,
    };
  }

  const failedCount = report.failed.reduce(
    (total, line) => total + line.names.length,
    0,
  );

  const attention = report.attention.filter(
    (row) => !redeployed.some((done) => done.name === row.name),
  );
  const global = report.target.kind === "global";
  const places = global
    ? (input.retried ?? input.reread ?? report.report ?? null)
    : null;
  const retry =
    places !== null && input.retried === null && report.unfinished === true;
  const hold = heldDeployView(report, input.globalFolders, skippedClean);
  const writtenByAgain = writtenHeldSkills(
    report,
    input.heldRun === null
      ? []
      : (heldDeployView(input.heldRun, input.globalFolders, skippedClean)
          ?.names ?? []),
    skippedClean,
  );
  const skipped = skippedClean.filter(
    (name) =>
      !hold?.names.includes(name) &&
      !writtenByAgain.some((row) => row.name === name),
  );
  const lines =
    hold?.lines ??
    (places === null
      ? null
      : writtenToLines({
          ran: {
            ...report,
            deployed: [...report.deployed, ...writtenByAgain],
          },
          report: places,
          skipped,
          retry,
        }));
  const landed = landedByRetry(report, input.landedByRetry);
  const deployed = [
    ...report.deployed,
    ...writtenByAgain,
    ...landed,
    ...redeployed,
  ];
  const stoppedHalfway = (line: BulkDeployReport["failed"][number]) =>
    places !== null && line.error === "deploy-incomplete";
  const stillFailed = failedCount - landed.length;
  const tried =
    deployed.length + (hold?.names.length ?? attention.length) + stillFailed;

  return {
    tone: "ran",
    targetLabel,
    heading: bulkDeployReportHeading(deployed.length, tried, targetLabel),
    deployed,
    skipped,
    attention: hold === null ? attention : [],
    failed: report.failed.filter((line) => !stoppedHalfway(line)),
    stoppedHalfway: report.failed.some(stoppedHalfway),
    writtenTo: lines,
    retry,
    hold,
  };
}

function writtenHeldSkills(
  report: BulkDeployReport,
  held: readonly string[],
  skippedClean: readonly string[],
): SkillRelease[] {
  const release = report.report?.release;
  if (release === undefined || release === null) return [];
  return held
    .filter((name) => skippedClean.includes(name))
    .filter((name) =>
      (report.report?.places ?? []).some((place) =>
        place.skills.some(
          (skill) => skill.name === name && skill.state === "written",
        ),
      ),
    )
    .map((name) => ({ name, version: release }));
}
