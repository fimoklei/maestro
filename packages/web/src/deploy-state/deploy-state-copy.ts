import type { NotUpdatedCopies } from "@maestro/core";
import {
  IMPORT_LOCAL_EDITS,
  REGISTER_REPOSITORY,
  rereadLabel,
  UNREGISTER,
} from "../ui/control-labels";
import { originNotRead } from "../ui/github-link-copy";
import type { NoticeContent } from "../ui/notice";
import {
  machine,
  machineList,
  named,
  namedList,
  type Phrase,
  phrase,
} from "../ui/phrase";
import type { SubListValue } from "../ui/sub-list-row";
import { CLEAR_FILTERS } from "../ui/view-options-copy";
import type { FolderCounts } from "./global-skill-readings";
import { joinNames } from "./join-names";

// Every word the Deploy-state screen shows outside its dialogs.

export const TARGET_LABEL = "Target";

export const GLOBAL = "Global";
export const REPOSITORIES = "Repositories";
export const REPOSITORY = "Repository";

export const TARGETS_FACT = "Targets";

export const CHANGED_FACT = "Changed";
export const COMPARED_FACT = "Compared";
export const EXTRA_FILES_FACT = "Extra files";

export const DEPLOYED_SKILLS = "Deployed skills";

export const VERSION_UNKNOWN = "(version unknown)";

// Register repository on the Repositories screen is the only registration
// control, so every sentence that needs one names both.
export const REGISTER_STEP = `Select ${REGISTER_REPOSITORY} on the Repositories screen`;

// Information, never a control.
export const NO_REPOSITORIES = `No repositories yet. ${REGISTER_STEP}.`;

export const NO_FILTER_MATCH = {
  title: "No targets match the filters",
  description: `${CLEAR_FILTERS} to show the targets.`,
};

// The Global group's line while no supported tool is detected.
const TOOL_START_STEP =
  "Claude Code or Codex and start it once to deploy skills globally";

export const NO_TOOL_DETECTED = `Install ${TOOL_START_STEP}.`;

export const REREAD_AFTER_TOOL_START = `Then select ${rereadLabel("Deploy-state")}.`;

export const NO_TARGETS = {
  title: "No targets yet",
  description: `${REGISTER_STEP} to deploy skills to a repository, or install ${TOOL_START_STEP}.`,
};

/** The pane's line for behind names that are no deployed skill. */
export const packageBehindNotice = (
  names: readonly string[],
): NoticeContent => ({
  level: "info",
  ...(names.length === 1
    ? {
        label: "Package also behind",
        message: phrase`${namedList(names)} isn't a skill.`,
      }
    : {
        label: "Packages also behind",
        message: phrase`${namedList(names)} aren't skills.`,
      }),
});

const NOT_READ_LABEL = "Couldn't read Deploy-state";
const NOT_READ_PARTS = {
  global: "Global",
  repos: "the list of registered repositories",
} as const;

// The band's one failed-read notice: every part shares the one re-read.
export const deployStateNotRead = (
  parts: readonly (keyof typeof NOT_READ_PARTS)[],
) =>
  ({
    level: "error",
    label: NOT_READ_LABEL,
    message: `Select ${rereadLabel("Deploy-state")} to read every target again.`,
    detail: `Couldn't read ${joinNames(parts.map((part) => NOT_READ_PARTS[part]))}.`,
  }) as const;
// An unread repository is an Unknown reading: its pane states it in a line, not a notice.
export const REPO_NOT_READ = "Couldn't read this repository's deploy-state.";
export const REPO_NOT_READ_LINE = `${REPO_NOT_READ} Select ${rereadLabel("Deploy-state")} to read it again.`;

export const FOLDER_MISSING_REASON =
  "Maestro can't read this repository because its folder isn't at the registered path.";
export const FOLDER_MISSING_LINE = `There's no folder at this path, so Maestro can't read this repository. Put the folder back, then select ${rereadLabel("Deploy-state")}. To stop tracking it, select ${UNREGISTER} on the Repositories screen.`;

// The GitHub column's Unknown cause, also said in the Status card and the pane.
export const ORIGIN_NOT_READ = originNotRead("Deploy-state");

// A selected skill's folder on GitHub, as its ⋮ item.
export const VIEW_SKILL_ON_GITHUB = "View skill on GitHub";

// Import local edits' checking line, and the line beside a blocked Remove skill.
export const CHECKING_LOCAL_EDITS = "Checking for local edits…";

export const GLOBAL_FOLDERS = "Global folders";

const joinParts = (parts: readonly string[]) => parts.join(" · ");

/**
 * A Global folder's meta line in the Global pane, the only place a detected
 * tool is named: its readers, then each count above 0. One list, so no full stop.
 */
export function folderMetaLine(
  readBy: { tools: readonly string[]; others: boolean },
  counts: FolderCounts,
): string {
  const readers = readBy.others ? [...readBy.tools, "others"] : readBy.tools;
  return joinParts([
    `Read by ${joinNames(readers)}`,
    ...(counts.missing > 0 ? [`${counts.missing} missing`] : []),
    ...(counts.notUpdated > 0 ? [`${counts.notUpdated} not updated`] : []),
    ...(counts.localEdits > 0 ? [`${counts.localEdits} with local edits`] : []),
  ]);
}

export function folderCountsLine(counts: FolderCounts): string | null {
  const [first, ...rest] = [
    { count: counts.localEdits, words: "with local edits" },
    { count: counts.missing, words: "missing" },
    { count: counts.notUpdated, words: "not updated" },
  ].filter(({ count }) => count > 0);
  if (first === undefined) return null;
  return joinParts([
    `${first.count} ${first.count === 1 ? "skill" : "skills"} ${first.words}`,
    ...rest.map(({ count, words }) => `${count} ${words}`),
  ]);
}

/**
 * A Global skill row's value where its copies deviate: the one folder's path,
 * or a count of the `deviating` folders out of the `written` ones.
 */
export function deviatingFoldersValue(
  deviating: readonly string[],
  written: number,
): SubListValue {
  const [only] = deviating;
  if (deviating.length === 1 && only !== undefined)
    return { text: only, machine: true };
  const text =
    deviating.length < written
      ? `${deviating.length} folders`
      : written === 2
        ? "Both folders"
        : `All ${written} folders`;
  return { text, machine: false };
}

/** A Global skill row's hover: the folders its copies deviate in. */
export const inFoldersHint = (folders: readonly string[]): Phrase =>
  phrase`In ${machineList(folders)}.`;

/** A Global skill row's Missing hover. */
export const noCopyInHint = (folder: string): Phrase =>
  phrase`No copy in ${machine(folder)}.`;

/** A Global dialog's list of the Global folders its action writes. */
export const WRITES_TO = "Writes to";

const NOT_WRITTEN = "not written";

const copyCount = (count: number) =>
  `${count} ${count === 1 ? "copy" : "copies"}`;

const withCopyCount = (note: string, count: number) =>
  count === 0 ? note : joinParts([note, copyCount(count)]);

/** Beside a Global folder whose tool is not detected. */
export const notDetectedNote = (tool: string) => `${tool} not detected`;

/** Beside a Global folder Global does not write, its tool not detected. */
export const notWrittenNote = (tool: string) =>
  joinParts([notDetectedNote(tool), NOT_WRITTEN]);

export const copiesDifferNote = (tool: string, count: number) =>
  joinParts([
    `${copyCount(count)} ${count === 1 ? "differs" : "differ"}`,
    notDetectedNote(tool),
  ]);

/** A Global folder that lacks skills of Global's one skill list. */
export const skillsMissingLine = (
  folder: string,
  missing: number,
  deployed: number,
): Phrase =>
  deployed === 1
    ? phrase`The deployed skill is missing in ${machine(folder)}.`
    : phrase`${missing} of ${deployed} deployed skills ${missing === 1 ? "is" : "are"} missing in ${machine(folder)}.`;

/** Beside an undetected tool's folder: the copies of Global's skills it still holds. */
export const strayCopiesNote = (tool: string, count: number) =>
  withCopyCount(notWrittenNote(tool), count);

export const FORMER_CLAUDE_FOLDER = "Former Claude Code folder";

export const formerFolderNote = (count: number) =>
  withCopyCount(joinParts([FORMER_CLAUDE_FOLDER, NOT_WRITTEN]), count);

export function formerCopiesLine(
  folder: string,
  count: number,
  current: string | null,
): Phrase {
  const one = count === 1;
  const contains = phrase`${machine(folder)} still contains ${count} ${one ? "copy" : "copies"} from before ${machine("CLAUDE_CONFIG_DIR")} changed.`;
  const remove = `Remove Global's last skill to delete ${one ? "it" : "them"}.`;
  return current === null
    ? phrase`${contains} ${remove}`
    : phrase`${contains} Global now writes ${machine(current)} and doesn't update ${one ? "this copy" : "these copies"}. ${remove}`;
}

/** Why Global reads Not updated: copies in an undetected tool's folder differ from the Target release. */
export const strayDiffersLine = (
  folder: string,
  count: number,
  release: string,
  tool: string,
): Phrase =>
  phrase`${count} ${count === 1 ? "copy" : "copies"} in ${machine(folder)} ${count === 1 ? "differs" : "differ"} from ${machine(release)}. Global doesn't write there because ${tool} isn't detected.`;

/**
 * The copies an undetected tool's folder holds, which OpenCode loads instead
 * of the ones in `instead`, the folder Global writes (#1793).
 */
export function strayCopiesLine(
  folder: string,
  names: readonly string[],
  instead: string,
): Phrase {
  const where = machine(folder);
  const one = names.length === 1;
  return phrase`Global doesn't update ${namedList(names)} in ${where}. OpenCode loads ${one ? "this copy" : "these copies"} instead of ${one ? "the one" : "the ones"} in ${machine(instead)}. To load the current release, delete ${one ? "it" : "them"} from ${where} yourself.`;
}

/**
 * A Global folder's unedited copies at another release than the Target
 * release. With no release matched, it names none and never says older.
 */
export function notUpdatedLine(
  folder: string,
  { targetRelease, copies }: NotUpdatedCopies,
): Phrase {
  const [first] = copies;
  if (first === undefined) return phrase``;
  const where = machine(folder);
  const target = machine(targetRelease);
  const subject =
    copies.length === 1
      ? phrase`${named(first.name)} in ${where} is`
      : phrase`${copies.length} skills in ${where} are`;
  const stillAt = new Set(copies.map((copy) => copy.stillAt));
  if (stillAt.has(null)) {
    const missing =
      copies.length === 1
        ? phrase`${named(first.name)} in ${where} isn't`
        : phrase`${copies.length} skills in ${where} aren't`;
    return phrase`${missing} at the Target release ${target}.`;
  }
  const at =
    stillAt.size === 1 && first.stillAt !== null
      ? machine(first.stillAt)
      : "older releases";
  return phrase`${subject} still at ${at}, but the Target release is ${target}.`;
}

export const otherOriginLine = (origins: readonly string[]) =>
  phrase`Holds skills, hooks and MCP servers deployed from ${namedList(origins)}.`;

const KEEP_LOCAL_EDITS = "Import them into the Harness to keep them.";
const KEEP_BEFORE_UPDATE =
  "Updating replaces them, so import them into the Harness first to keep them.";
const CARD_KEEP_LOCAL_EDITS = `Select ${IMPORT_LOCAL_EDITS} to keep them.`;

const localEditsReason = (names: readonly string[]) =>
  names.length === 1
    ? phrase`1 skill has changes that aren't in the latest release: ${namedList(names)}.`
    : phrase`${names.length} skills have changes that aren't in the latest release: ${namedList(names)}.`;

export const localEditsLine = (names: readonly string[], behind: boolean) =>
  phrase`${localEditsReason(names)} ${behind ? KEEP_BEFORE_UPDATE : KEEP_LOCAL_EDITS}`;

/** The Global pane's one paragraph on its local edits: a count, no folder and no skill. */
export const globalLocalEditsLine = (count: number, behind: boolean) =>
  `${count} ${count === 1 ? "skill has" : "skills have"} changes that aren't in the latest release. ${behind ? KEEP_BEFORE_UPDATE : KEEP_LOCAL_EDITS}`;

/** The Status hover card's Local edits reason; `latest` is the newer release, null where not behind. */
export const localEditsCardLine = (
  names: readonly string[],
  latest: string | null,
) =>
  latest === null
    ? phrase`${localEditsReason(names)} ${CARD_KEEP_LOCAL_EDITS}`
    : phrase`${localEditsReason(names)} To keep them, select ${IMPORT_LOCAL_EDITS} before you update to ${machine(latest)}.`;

// A skill row's mark carries its reading's hint as its tooltip: one fact, no action.
export const NO_LONGER_RELEASED_HINT = "Not in the latest release.";
export const UNREACHED_HINT = "Update check didn't run.";
// Must match the server's timeout on an apm read.
export const TIMED_OUT_HINT = "Update check timed out after 1 minute.";
