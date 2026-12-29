// A Global Report's `Written to` list: how many skills each Global folder got,
// and the skills no other part of the Report names.
import type {
  GlobalFolderState,
  ReportPlace,
  ReportSkill,
} from "@maestro/core";
import type { Problem } from "../ui/notice";
import {
  type Copy,
  machine,
  named,
  namedList,
  type Phrase,
  phrase,
} from "../ui/phrase";
import { notWrittenNote } from "./deploy-state-copy";
import { DEPLOY_AGAIN } from "./notice-copy";
import { UNFINISHED_HEADINGS } from "./release-head-copy";
import { toolDisplayName } from "./tool-presentation";
import {
  CHECK_ITS_STATE,
  CHECK_THE_TARGET,
  CHECK_THEIR_STATE,
  UNLANDED_LABELS,
  type UnlandedState,
} from "./update-target-copy";

export const WRITTEN_TO = "Written to";
const RETRY_DEPLOY_STEP = "Retry the deploy to run it again.";

export type WrittenToLine = {
  fact: Copy;
  problem: Problem | null;
};

export type WrittenToRow = WrittenToLine & {
  path: string;
  muted: boolean;
};

const skills = (n: number) => `${n} ${n === 1 ? "skill" : "skills"}`;

export type FolderReport = ReportPlace & { path: string };

export const folderReports = (places: readonly ReportPlace[]): FolderReport[] =>
  places.flatMap((place) =>
    place.path === null ? [] : [{ ...place, path: place.path }],
  );

/** A Global folder as a dialog names it: by path, with whether Global writes it. */
export type GlobalFolderRef = Pick<
  GlobalFolderState,
  "path" | "tool" | "detected" | "former"
>;

/**
 * One row per Global folder. `line` states a folder the write reached; a
 * folder it skipped reads muted, naming its undetected tool.
 */
export function folderRows<F extends GlobalFolderRef>(
  folders: readonly F[],
  line: (folder: F) => WrittenToLine,
): WrittenToRow[] {
  return folders
    .filter((folder) => folder.former !== true)
    .map((folder) => ({
      path: folder.path,
      muted: !folder.detected,
      ...(folder.detected
        ? line(folder)
        : {
            fact: notWrittenNote(toolDisplayName(folder.tool)),
            problem: null,
          }),
    }));
}

const deployedFact = (got: number, asked: number): string =>
  `${got === asked ? "" : `${got} of `}${skills(asked)} deployed`;

/** A folder a deploy held by local edits wrote nothing to. */
export const heldLine = (held: number): WrittenToLine => ({
  fact: deployedFact(0, held),
  problem: null,
});

/** Every folder Global writes reads Not confirmed: nothing read them back. */
export const unconfirmedLine: WrittenToLine = {
  fact: UNLANDED_LABELS["not-confirmed"],
  problem: null,
};

export function writtenToLine(
  folder: FolderReport,
  {
    statedElsewhere,
    retry,
  }: { statedElsewhere: ReadonlySet<string>; retry: boolean },
): WrittenToLine {
  return {
    fact: folderFact(folder, deployedFact),
    problem: folderProblem(
      folder.skills.filter(
        (skill): skill is UnlandedSkill =>
          isUnlanded(skill) && !statedElsewhere.has(skill.name),
      ),
      retry,
    ),
  };
}

export const updatedToLine = (
  folder: FolderReport,
  release: string,
): WrittenToLine => ({
  fact: folderFact(
    folder,
    (got, asked) =>
      phrase`${got === asked ? "" : `${got} of `}${skills(asked)} at ${machine(release)}`,
  ),
  problem: null,
});

function folderFact(
  folder: FolderReport,
  fact: (got: number, asked: number) => Copy,
): Copy {
  const asked = folder.skills.filter(
    ({ state }) => state !== "removed" && state !== "not-removed",
  );
  const count = (...states: ReportSkill["state"][]) =>
    asked.filter((skill) => states.includes(skill.state)).length;
  return asked.length > 0 && count("not-confirmed") === asked.length
    ? `0 of ${skills(asked.length)} confirmed`
    : fact(count("written", "already-at-release"), asked.length);
}

type UnlandedSkill = ReportSkill & { state: UnlandedState };

const isUnlanded = (skill: ReportSkill): skill is UnlandedSkill =>
  Object.hasOwn(UNLANDED_LABELS, skill.state);

function folderProblem(
  short: readonly UnlandedSkill[],
  retry: boolean,
): Problem | null {
  const [first] = short;
  if (first === undefined) return null;
  const unread = short.every((skill) => skill.state === "not-confirmed");
  return {
    tone: unread ? "attention" : "failed",
    label: short.every((skill) => skill.state === first.state)
      ? UNLANDED_LABELS[first.state]
      : UNFINISHED_HEADINGS.deploy,
    message: retry
      ? RETRY_DEPLOY_STEP
      : unread
        ? short.length === 1
          ? CHECK_ITS_STATE
          : CHECK_THEIR_STATE
        : `${CHECK_THE_TARGET}, ${DEPLOY_AGAIN}`,
    detail: shortfall(short),
  };
}

function shortfall(short: readonly UnlandedSkill[]): Phrase {
  const inState = (state: UnlandedState) =>
    short.filter((skill) => skill.state === state).map((skill) => skill.name);
  const missing = inState("missing");
  const notRemoved = inState("not-removed");
  const unread = inState("not-confirmed");
  const sentences = [
    ...(missing.length === 0
      ? []
      : [
          phrase`${namedList(missing)} ${missing.length === 1 ? "isn't" : "aren't"} in this folder.`,
        ]),
    ...short.flatMap((skill) =>
      skill.state !== "not-updated"
        ? []
        : skill.stillAt === null
          ? [phrase`${named(skill.name)} didn't update.`]
          : [
              phrase`${named(skill.name)} is still at ${machine(skill.stillAt)}.`,
            ],
    ),
    ...(notRemoved.length === 0
      ? []
      : [
          phrase`${namedList(notRemoved)} ${notRemoved.length === 1 ? "is" : "are"} still in this folder.`,
        ]),
    ...(unread.length === 0
      ? []
      : [phrase`Maestro couldn't read ${namedList(unread)} back.`]),
  ];
  return sentences.reduce((all, sentence) => phrase`${all} ${sentence}`);
}
