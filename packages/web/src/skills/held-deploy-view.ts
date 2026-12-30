// A Global deploy that local edits on a deployed skill held whole: nothing
// reached any folder, and one footer Deploy again carries every held row's
// receipt (#952).
import type { BulkDeployReport, HeldSkill } from "@maestro/core";
import { deployNoticeFor } from "../deploy-state/notice-copy";
import {
  folderRows,
  type GlobalFolderRef,
  heldLine,
} from "../deploy-state/written-to-copy";
import type { NoticeContent } from "../ui/notice";
import type { WrittenToRow } from "../ui/written-to";
import { heldDeployNotice } from "./held-deploy-copy";

export type HeldDeployView = {
  /** Every skill the hold kept back, a skipped one with the edits included. */
  names: string[];
  /** The rows Deploy again sends, each with its own receipt. */
  held: HeldSkill[];
  notice: NoticeContent;
  writtenTo: WrittenToRow[];
};

const wroteAny = (report: BulkDeployReport): boolean => {
  const asked = new Set([
    ...report.attention.map((row) => row.name),
    ...report.failed
      .filter((line) => line.error === "deploy-incomplete")
      .flatMap((line) => line.names),
  ]);
  return (report.report?.places ?? []).some((place) =>
    place.skills.some(
      (skill) => asked.has(skill.name) && skill.state !== "refused",
    ),
  );
};

const unreadSkills = (report: BulkDeployReport): number => {
  const skills = (report.report?.places ?? []).flatMap((place) => place.skills);
  return report.failed
    .flatMap((line) => line.names)
    .filter((name) =>
      skills.some(
        (skill) => skill.name === name && skill.state === "not-confirmed",
      ),
    ).length;
};

const provesNothingWritten = (
  line: BulkDeployReport["failed"][number],
): boolean => deployNoticeFor(line, null).wholeRun !== undefined;

/**
 * Null unless every row of a Global run that wrote nothing is held by local
 * edits. `skipped`: the skills the plan did not send as already up to date.
 */
export function heldDeployView(
  report: BulkDeployReport,
  folders: readonly GlobalFolderRef[],
  skipped: readonly string[],
): HeldDeployView | null {
  const rows = report.attention;
  const isHold =
    report.target.kind === "global" &&
    report.deployed.length === 0 &&
    !wroteAny(report) &&
    rows.length > 0 &&
    rows.every(
      (row) =>
        row.error === "deployed-diverged-from-lock" &&
        row.copyReceipt !== undefined &&
        row.blockingCopies !== undefined &&
        row.blockingCopies.length > 0 &&
        row.blockingCopies.every((copy) => copy.verdict === "local-edits"),
    );
  if (!isHold) return null;
  const edited = [
    ...new Set(
      rows.flatMap((row) => (row.blockingCopies ?? []).map((c) => c.name)),
    ),
  ];
  // A skill the plan skipped as current by release, whose own edits hold the
  // run: Deploy again replaces its copy too, so it is no up-to-date skill.
  const names = [
    ...rows.map((row) => row.name),
    ...skipped.filter((name) => edited.includes(name)),
  ];
  return {
    names,
    held: rows.map((row) => ({
      name: row.name,
      confirmedCopyReceipt: row.copyReceipt ?? "",
    })),
    notice: {
      level: "warning",
      ...heldDeployNotice({
        edited,
        held: names,
        nothingDeployed: report.failed.every(provesNothingWritten),
      }),
    },
    writtenTo: folderRows(folders, () =>
      heldLine(names.length, unreadSkills(report)),
    ),
  };
}
