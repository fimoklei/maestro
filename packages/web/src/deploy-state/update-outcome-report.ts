import type {
  ReportSkillState,
  SupportedTool,
  WriteReport,
} from "@maestro/core";
import type { NoticeContent } from "../ui/notice";
import { type Copy, machine, phrase } from "../ui/phrase";
import type { ReportGroup } from "../ui/report";
import type { WrittenToRow } from "../ui/written-to";
import type { DeployStateNotice } from "./notice-copy";
import { toolDisplayName } from "./tool-presentation";
import {
  isUnlanded,
  outcomeDescription,
  outcomeProblem,
  outcomeRowName,
  UPDATE_INCOMPLETE_SENTENCE,
} from "./update-target-copy";
import {
  folderReports,
  folderRows,
  type GlobalFolderRef,
  unconfirmedLine,
  updatedToLine,
} from "./written-to-copy";

export type UpdateRow = {
  name: string;
  tool: SupportedTool | null;
  state: ReportSkillState;
};

export type UpdateCause =
  DeployStateNotice | { fallback: DeployStateNotice } | "in-failure";

type ReadBack = (
  | { kind: "skills"; rows: readonly UpdateRow[] }
  | { kind: "folders"; report: WriteReport }
) & { cause: UpdateCause | null };

/** What the dialog shows once an update ran. */
export type UpdateRunView =
  | ReadBack
  // Global, where nothing read the folders back.
  | { kind: "unknown" };

type SkillReading = {
  name: string;
  place: Copy | null;
  state: ReportSkillState;
  stillAt: string | null;
};

export const updateRows = (report: WriteReport): UpdateRow[] =>
  report.places.flatMap((place) =>
    place.skills.map((skill) => ({
      name: skill.name,
      tool: place.tool,
      state: skill.state,
    })),
  );

export function updateOutcomeReport({
  outcome,
  releases,
  removed,
  retry,
}: {
  outcome: ReadBack;
  releases: { from: string; to: string };
  removed: readonly string[];
  /** Retry update is on screen, so a failure names it as the next step. */
  retry: boolean;
}): {
  bar: NoticeContent | null;
  description: string;
  groups: ReportGroup[];
  writtenTo: WrittenToRow[] | null;
  unlanded: ReadonlySet<string>;
  stoppedHalfway: boolean;
} {
  const release =
    outcome.kind === "folders"
      ? (outcome.report.release ?? releases.to)
      : releases.to;
  const read = foldAgreeingPlaces(
    outcome.kind === "folders"
      ? folderSkills(outcome.report)
      : repositorySkills(outcome.rows, releases.from),
  );
  const skills =
    outcome.kind === "folders" && retry
      ? [...read, ...unreadRemovals(removed, read)]
      : read;
  const unlanded = skills.filter(isUnlanded);
  const { rowCause, bar } = causeOf(outcome.cause);
  const rows = unlanded.map((skill) => ({
    name: outcomeRowName(skill.name, skill.place),
    problem: outcomeProblem({
      state: skill.state,
      stillAt: skill.stillAt,
      release,
      retry,
      count: unlanded.filter((other) => sameReading(other, skill)).length,
    }),
  }));
  const failed = rows
    .filter((row) => row.problem.tone === "failed")
    .map((row) => ({
      ...row,
      problem:
        rowCause === null
          ? row.problem
          : rowCause === "in-failure"
            ? ("in-bar" as const)
            : { ...rowCause, tone: "failed" as const },
    }));
  const unconfirmed = rows.filter((row) => row.problem.tone === "attention");
  const names = new Set(unlanded.map((skill) => skill.name));
  const verdict =
    failed.length > 0
      ? "failed"
      : read.some(isUnlanded)
        ? "unconfirmed"
        : "landed";
  return {
    bar: bar === null || failed.length > 0 ? null : { ...bar, level: "error" },
    description:
      retry && verdict === "landed"
        ? outcome.cause === null
          ? UPDATE_INCOMPLETE_SENTENCE
          : outcomeDescription(release, "unconfirmed")
        : outcomeDescription(release, verdict),
    groups: [
      { tone: "failed", label: "Failed", landed: false, rows: failed },
      {
        tone: "attention",
        label: "Attention",
        landed: false,
        rows: unconfirmed,
      },
    ],
    writtenTo:
      outcome.kind === "folders"
        ? folderRows(folderReports(outcome.report.places), (folder) =>
            updatedToLine(folder, release),
          )
        : null,
    unlanded: names,
    stoppedHalfway: skills.some(
      (skill) => !isUnlanded(skill) && names.has(skill.name),
    ),
  };
}

const causeOf = (
  cause: UpdateCause | null,
): {
  rowCause: DeployStateNotice | "in-failure" | null;
  bar: DeployStateNotice | null;
} =>
  cause === null || cause === "in-failure"
    ? { rowCause: cause, bar: null }
    : "fallback" in cause
      ? { rowCause: null, bar: cause.fallback }
      : { rowCause: cause, bar: cause };

/** Every folder Global writes reads Not confirmed: nothing read them back. */
export const unconfirmedRows = (
  folders: readonly GlobalFolderRef[],
): WrittenToRow[] => folderRows(folders, () => unconfirmedLine);

const repositorySkills = (
  rows: readonly UpdateRow[],
  stillAt: string,
): SkillReading[] =>
  rows.map(({ name, tool, state }) => ({
    name,
    place: tool === null ? null : toolDisplayName(tool),
    state,
    stillAt,
  }));

const unreadRemovals = (
  removed: readonly string[],
  read: readonly SkillReading[],
): SkillReading[] =>
  removed
    .filter((name) => !read.some((skill) => skill.name === name))
    .map((name) => ({
      name,
      place: null,
      state: "not-confirmed",
      stillAt: null,
    }));

const folderSkills = (report: WriteReport): SkillReading[] =>
  folderReports(report.places).flatMap((folder) =>
    folder.skills.map((skill) => ({
      name: skill.name,
      place: phrase`${machine(folder.path)}`,
      state: skill.state,
      stillAt: skill.state === "not-updated" ? skill.stillAt : null,
    })),
  );

const sameReading = (one: SkillReading, other: SkillReading): boolean =>
  one.state === other.state && one.stillAt === other.stillAt;

function foldAgreeingPlaces(skills: readonly SkillReading[]): SkillReading[] {
  const byName = new Map<string, SkillReading[]>();
  for (const skill of skills) {
    byName.set(skill.name, [...(byName.get(skill.name) ?? []), skill]);
  }
  return [...byName.values()].flatMap((group) => {
    const [first] = group;
    if (first === undefined) return [];
    return group.every((skill) => sameReading(skill, first))
      ? [{ ...first, place: null }]
      : group;
  });
}
