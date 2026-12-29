import type {
  ReportSkillState,
  SupportedTool,
  WriteReport,
} from "@maestro/core";
import type { FoldLine } from "../ui/fold-list";
import type { ReportGroup } from "../ui/report";
import { toolDisplayName } from "./tool-presentation";
import {
  outcomeHeading,
  outcomeProblem,
  outcomeRowName,
  UNLANDED_LABELS,
  type UnlandedState,
  UPDATE_INCOMPLETE,
} from "./update-target-copy";
import {
  folderLines,
  folderReports,
  type GlobalFolderRef,
  unconfirmedLine,
  updatedToLine,
} from "./written-to-copy";

export type UpdateRow = {
  name: string;
  tool: SupportedTool | null;
  state: ReportSkillState;
};

type ReadBack =
  | { kind: "skills"; rows: readonly UpdateRow[] }
  | { kind: "folders"; report: WriteReport };

/** What the dialog shows once an update ran. */
export type UpdateRunView =
  | ReadBack
  // Global, where nothing read the folders back.
  | { kind: "unknown" };

type SkillReading<State extends ReportSkillState = ReportSkillState> = {
  name: string;
  place: string | null;
  state: State;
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
  retry,
}: {
  outcome: ReadBack;
  releases: { from: string; to: string };
  /** Retry update is on screen, so a failure names it as the next step. */
  retry: boolean;
}): {
  heading: string;
  groups: ReportGroup[];
  lines: FoldLine[] | null;
  unlanded: ReadonlySet<string>;
  stoppedHalfway: boolean;
} {
  const release =
    outcome.kind === "folders"
      ? (outcome.report.release ?? releases.to)
      : releases.to;
  const skills = foldAgreeingPlaces(
    outcome.kind === "folders"
      ? folderSkills(outcome.report)
      : repositorySkills(outcome.rows, releases.from),
  );
  const unlanded = skills.filter(isUnlanded);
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
  const failed = rows.filter((row) => row.problem.tone === "failed");
  const unconfirmed = rows.filter((row) => row.problem.tone === "attention");
  const names = new Set(unlanded.map((skill) => skill.name));
  const verdict =
    failed.length > 0
      ? "failed"
      : unconfirmed.length > 0
        ? "unconfirmed"
        : "landed";
  return {
    // Every skill can read at the release while the record still disagrees.
    heading:
      retry && verdict === "landed"
        ? UPDATE_INCOMPLETE
        : outcomeHeading(release, verdict),
    groups: [
      { tone: "failed", label: "Failed", landed: false, rows: failed },
      {
        tone: "attention",
        label: "Attention",
        landed: false,
        rows: unconfirmed,
      },
    ],
    lines:
      outcome.kind === "folders"
        ? folderLines(folderReports(outcome.report.places), (folder) =>
            updatedToLine(folder, { release, retry }),
          )
        : null,
    unlanded: names,
    stoppedHalfway: skills.some(
      (skill) => !isUnlanded(skill) && names.has(skill.name),
    ),
  };
}

/** Every folder Global writes reads Not confirmed: nothing read them back. */
export const unconfirmedLines = (
  folders: readonly GlobalFolderRef[],
): FoldLine[] => folderLines(folders, () => unconfirmedLine);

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

const folderSkills = (report: WriteReport): SkillReading[] =>
  folderReports(report.places).flatMap((folder) =>
    folder.skills.map((skill) => ({
      name: skill.name,
      place: folder.path,
      state: skill.state,
      stillAt: skill.state === "not-updated" ? skill.stillAt : null,
    })),
  );

const isUnlanded = (
  skill: SkillReading,
): skill is SkillReading<UnlandedState> =>
  Object.hasOwn(UNLANDED_LABELS, skill.state);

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
