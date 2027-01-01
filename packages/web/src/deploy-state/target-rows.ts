import type {
  DeployedPrimitive,
  GitHubPage,
  GlobalFolderState,
  PendingOperation,
  PinnedPerSkill,
  RegistryEntry,
  ReleaseHead,
  SkippedEntry,
} from "@maestro/core";
import type { DriftViewModel } from "../drift/drift-view-model";
import { UP_TO_DATE } from "../inventory/skill-status";
import type { DeployTarget } from "../inventory/use-deploy-skill";
import type { Copy } from "../ui/phrase";
import type { StatusReading } from "../ui/status-reading";
import {
  FOLDER_MISSING_REASON,
  folderMetaLine,
  formerCopiesLine,
  formerFolderNote,
  GLOBAL,
  localEditsCardLine,
  NO_REPOSITORIES,
  NO_TOOL_DETECTED,
  notUpdatedLine,
  otherOriginLine,
  REPO_NOT_READ,
  REPOSITORIES,
  REREAD_AFTER_TOOL_START,
  skillsMissingLine,
  strayCopiesLine,
  strayCopiesNote,
  strayDiffersLine,
  TIMED_OUT_HINT,
  UNREACHED_HINT,
} from "./deploy-state-copy";
import {
  globalToolView,
  toDeployedView,
  withOtherOrigins,
} from "./deployed-view";
import { type FolderLine, folderLine } from "./folder-line";
import {
  type FolderCounts,
  globalSkillReadings,
} from "./global-skill-readings";
import {
  behindCardLine,
  copyChipText,
  globalBehindLine,
  LATEST_RELEASE_UNKNOWN,
  ON_LATEST_RELEASE,
  pinnedTagsLine,
  screenComparedFact,
  UNFINISHED_REASONS,
} from "./release-head-copy";
import type { RemoveDialogTarget } from "./remove-ledger-rows";
import {
  globalSkillRows,
  repoSkillRows,
  type SkillListRow,
} from "./skill-list-row";
import {
  skippedEntryReason,
  skippedEntryText,
  skippedNeedsAttention,
} from "./skipped-entry-text";
import { GLOBAL_ROW_ID, globalReading, repoReading } from "./target-readings";
import {
  BEHIND,
  EDITS_IN_HARNESS,
  FOLDER_MISSING,
  IN_SYNC,
  LOCAL_EDITS,
  NOT_UPDATED,
  SKILLS_MISSING,
  targetStatus,
  worstFolderReading,
} from "./target-status";
import { readByOf, toolDisplayName } from "./tool-presentation";
import type { GlobalDeployStateView } from "./use-global-deploy-state";

/** A Global folder under the Global row: read-only, with no action of its own. */
export type FolderRow = {
  path: string;
  /** Global writes this folder only while its tool is detected. */
  detected: boolean;
  /** The folder's reading; null where Global does not write it, or not read yet. */
  status: StatusReading | null;
  word: StatusReading | null;
  meta: string;
  line: FolderLine;
  /** Why the folder reads Not updated; null where it does not. */
  notUpdated: Copy | null;
  /** How many of Global's skills the folder lacks; null where it lacks none. */
  missing: Copy | null;
  /** Which tool loads the copies an undetected tool's folder holds; null where none. */
  strayCopies: Copy | null;
};

// One Deploy-state row per target: Global or a registered repository.
export type TargetRow = {
  id: string;
  group: typeof GLOBAL | typeof REPOSITORIES;
  name: string;
  path: string;
  target: RemoveDialogTarget;
  /** What an update or retry sends; every tool row names the one global target. */
  wire: DeployTarget;
  updateName: string;
  release: { current: string; latest: string | null } | null;
  status: StatusReading | null;
  /** Null until the target has been read. */
  skills: number | null;
  head?: ReleaseHead;
  pinned?: PinnedPerSkill;
  pending?: PendingOperation;
  primitives: DeployedPrimitive[];
  /** Deployed skills' rows, ready to render. */
  skillRows: SkillListRow[];
  drift: DriftViewModel;
  skipped: SkippedEntry[];
  otherOrigins: string[];
  extraFiles?: number;
  readFailed: boolean;
  folderMissing: boolean;
  /** A newer release exists and nothing unfinished stands before it. */
  behind: boolean;
  /** A repository's own GitHub page; absent for Global and where none exists. */
  github?: GitHubPage;
  /** The Release fact's page on GitHub; absent where none exists. */
  releaseGitHub?: GitHubPage;
  /** The Latest release fact's page on GitHub; absent where none exists. */
  latestReleaseGitHub?: GitHubPage;
  /** Global's folders, shown as read-only rows under it; absent on a repository. */
  folders?: FolderRow[];
};

/** Whether one skill's local edits can be imported from its target. */
export const canImportLocalEdits = (
  pending: PendingOperation | undefined,
  primitive: Pick<DeployedPrimitive, "copy">,
) => pending === undefined && primitive.copy === "local-edits";

/** Each Global folder's Not updated sentence, in folder order. */
const notUpdatedLines = (row: Pick<TargetRow, "folders">): Copy[] =>
  (row.folders ?? []).flatMap((folder) =>
    folder.notUpdated === null ? [] : [folder.notUpdated],
  );

/** Each Global folder's Skills missing sentence, in folder order. */
const skillsMissingLines = (row: Pick<TargetRow, "folders">): Copy[] =>
  (row.folders ?? []).flatMap((folder) =>
    folder.missing === null ? [] : [folder.missing],
  );

/**
 * The pane's lines on undetected tools' folders: which tool loads their
 * copies where one is proven, else how many differ. A written folder's
 * readings sit on its own row instead.
 */
export const undetectedFolderLines = (
  row: Pick<TargetRow, "folders">,
): Copy[] =>
  (row.folders ?? []).flatMap((folder) => {
    if (folder.detected) return [];
    const line = folder.strayCopies ?? folder.notUpdated;
    return line === null ? [] : [line];
  });

// OpenCode prefers Codex's folder over Claude Code's (#1793); the other way
// round no tool is proven to prefer the stray copy.
function openCodeLine(
  folder: GlobalFolderState,
  folders: readonly GlobalFolderState[],
): Copy | null {
  const copies = folder.strayCopies ?? [];
  const instead = folders.find(
    (each) => each.detected && each.tool === "claude",
  );
  if (folder.tool !== "codex" || instead === undefined || copies.length === 0) {
    return null;
  }
  return strayCopiesLine(
    folder.path,
    copies.map((copy) => copy.name),
    instead.path,
  );
}

const differingCopies = (
  folder: GlobalFolderState,
  release: string | undefined,
): number =>
  release === undefined || folder.detected || folder.former === true
    ? 0
    : (folder.strayCopies ?? []).filter((copy) => !copy.atRelease).length;

function strayDiffers(
  folder: GlobalFolderState,
  release: string | undefined,
): Copy | null {
  const differing = differingCopies(folder, release);
  return release === undefined || differing === 0
    ? null
    : strayDiffersLine(
        folder.path,
        differing,
        release,
        toolDisplayName(folder.tool),
      );
}

const holdsHarnessEdits = (primitives: readonly DeployedPrimitive[]) =>
  primitives.some((primitive) => primitive.copy === "edits-in-harness");

export const editedSkills = (primitives: readonly DeployedPrimitive[]) =>
  primitives
    .filter((primitive) => primitive.copy === "local-edits")
    .map((primitive) => primitive.name);

const releaseOf = (
  head: ReleaseHead | undefined,
  pinned: PinnedPerSkill | undefined,
): TargetRow["release"] =>
  head
    ? { current: head.release, latest: head.latestRelease }
    : pinned?.[0]
      ? { current: pinned[0].release, latest: null }
      : null;

const NO_COUNTS: FolderCounts = { missing: 0, notUpdated: 0, localEdits: 0 };

// Behind is Global's own axis: a folder whose copies all match the Target
// release is Up to date, also while a newer release exists.
const folderWord = (status: StatusReading | null): StatusReading | null =>
  status !== null &&
  (status.word === IN_SYNC.word || status.word === BEHIND.word)
    ? UP_TO_DATE
    : status;

export function globalRows(
  data: GlobalDeployStateView,
  drift: DriftViewModel,
  readFailed: boolean,
): TargetRow[] {
  const tools = data.detectedTools;
  // No tool, no folder Global writes: the group's own line says so.
  if (tools.length === 0) return [];
  const pending = data.pendingOperation;
  const { behind } = globalReading({ data, isError: readFailed });
  const table = globalSkillReadings(
    data.primitives.map((primitive) => primitive.name),
    data.folders,
  );
  // A failed read's stale copies count nowhere.
  const countsOf = (folder: GlobalFolderState): FolderCounts =>
    (readFailed
      ? undefined
      : table.folders.find((each) => each.path === folder.path)?.counts) ??
    NO_COUNTS;
  // Every folder shares Global's release, operation and read; only its own
  // copies differ.
  const readingOf = (folder: GlobalFolderState) => {
    const names = folder.primitives.map((primitive) => primitive.name);
    const counts = countsOf(folder);
    const indicator = readFailed
      ? "unknown"
      : withOtherOrigins(
          drift
            .forTool(names)
            .targetIndicator(
              globalToolView(names, data.skipped, data.releaseHead),
            ),
          data.otherOrigins,
        );
    return targetStatus({
      indicator,
      pinnedPerSkill: data.pinnedPerSkill !== undefined,
      behind,
      // A failed read's stale record never outranks its Unknown.
      pending: readFailed ? undefined : pending?.kind,
      localEdits: counts.localEdits > 0,
      editsInHarness: !readFailed && holdsHarnessEdits(folder.primitives),
      notUpdated: counts.notUpdated > 0,
      missing: counts.missing > 0,
    });
  };
  const release = data.releaseHead?.release;
  const claudeFolder =
    data.folders.find((folder) => folder.detected && folder.tool === "claude")
      ?.path ?? null;
  const unplaced = data.folders.map((folder) => {
    const status = folder.detected ? readingOf(folder) : null;
    const former = folder.former === true;
    return {
      source: folder,
      path: folder.path,
      detected: folder.detected,
      status,
      word: folderWord(status),
      meta: former
        ? formerFolderNote(readFailed ? 0 : folder.primitives.length)
        : folder.detected
          ? folderMetaLine(readByOf(folder.tool), countsOf(folder))
          : strayCopiesNote(
              toolDisplayName(folder.tool),
              readFailed ? 0 : (folder.strayCopies?.length ?? 0),
            ),
      missing:
        readFailed || !folder.missing?.length
          ? null
          : skillsMissingLine(
              folder.path,
              folder.missing.length,
              data.primitives.length,
            ),
      notUpdated:
        readFailed || former
          ? null
          : !folder.detected
            ? strayDiffers(folder, release)
            : !folder.notUpdated?.copies.length
              ? null
              : notUpdatedLine(folder.path, folder.notUpdated),
      strayCopies: readFailed
        ? null
        : former
          ? formerCopiesLine(
              folder.path,
              folder.primitives.length,
              claudeFolder,
            )
          : openCodeLine(folder, data.folders),
    };
  });
  const strayDiffer = unplaced.some(
    (folder) => !folder.detected && folder.notUpdated !== null,
  );
  const status = worstFolderReading([
    ...unplaced.filter((folder) => folder.detected).map((f) => f.status),
    ...(strayDiffer ? [NOT_UPDATED] : []),
  ]);
  const folders: FolderRow[] = unplaced.map(({ source, ...folder }) => ({
    ...folder,
    line: folderLine(
      folder.detected
        ? { written: true, word: folder.word, counts: countsOf(source) }
        : {
            written: false,
            tool: toolDisplayName(source.tool),
            differing: differingCopies(source, release),
          },
      status,
    ),
  }));
  const names = data.primitives.map((primitive) => primitive.name);
  const globalDrift = drift.forTool(names);
  return [
    {
      id: GLOBAL_ROW_ID,
      group: GLOBAL,
      name: GLOBAL,
      path: "",
      target: {
        kind: "global",
        folders: data.folders
          .filter((folder) => folder.detected)
          .map((folder) => folder.path),
      },
      wire: { kind: "global" },
      updateName: GLOBAL,
      release: releaseOf(data.releaseHead, data.pinnedPerSkill),
      status,
      skills: data.primitives.length,
      ...(data.releaseHead ? { head: data.releaseHead } : {}),
      ...(data.releaseGitHub ? { releaseGitHub: data.releaseGitHub } : {}),
      ...(data.latestReleaseGitHub
        ? { latestReleaseGitHub: data.latestReleaseGitHub }
        : {}),
      ...(data.pinnedPerSkill ? { pinned: data.pinnedPerSkill } : {}),
      // A failed read's stale record offers no retry: Re-read is the way back.
      ...(pending && !readFailed ? { pending } : {}),
      primitives: data.primitives,
      // A failed read's stale copies name no folder.
      skillRows: readFailed
        ? repoSkillRows(data.primitives, globalDrift)
        : globalSkillRows(data.primitives, globalDrift, table),
      drift: globalDrift,
      skipped: data.skipped,
      otherOrigins: data.otherOrigins,
      ...(data.extraFiles === undefined ? {} : { extraFiles: data.extraFiles }),
      readFailed,
      folderMissing: false,
      behind,
      folders,
    },
  ];
}

type RepoRead = {
  data:
    | {
        primitives: DeployedPrimitive[];
        skipped: SkippedEntry[];
        releaseHead?: ReleaseHead;
        pinnedPerSkill?: PinnedPerSkill;
        extraFiles?: number;
        pendingOperation?: PendingOperation;
        github?: GitHubPage;
        releaseGitHub?: GitHubPage;
        latestReleaseGitHub?: GitHubPage;
      }
    | undefined;
  isError: boolean;
};

export function repoRow(
  entry: RegistryEntry,
  siblings: readonly string[],
  read: RepoRead,
  drift: DriftViewModel,
): TargetRow {
  const repoPath = entry.path;
  const { id, name: label, state, behind } = repoReading(entry, siblings, read);
  const folderMissing = state === "folder-missing";
  const readFailed = state === "read-failed";
  const data = folderMissing ? undefined : read.data;
  const head = data?.releaseHead;
  const pinned = data?.pinnedPerSkill;
  const pending = data?.pendingOperation;
  return {
    id,
    group: REPOSITORIES,
    name: label,
    path: repoPath,
    target: { kind: "repo", repoPath, name: label },
    wire: { kind: "repo", repoPath },
    updateName: label,
    release: releaseOf(head, pinned),
    status: folderMissing
      ? FOLDER_MISSING
      : targetStatus({
          indicator: drift.targetIndicator(toDeployedView(read)),
          pinnedPerSkill: pinned !== undefined,
          behind,
          pending: readFailed ? undefined : pending?.kind,
          localEdits:
            !readFailed && editedSkills(data?.primitives ?? []).length > 0,
          editsInHarness:
            !readFailed && holdsHarnessEdits(data?.primitives ?? []),
        }),
    skills: data === undefined ? null : data.primitives.length,
    ...(head ? { head } : {}),
    ...(pinned ? { pinned } : {}),
    ...(pending && !readFailed ? { pending } : {}),
    primitives: data?.primitives ?? [],
    skillRows: repoSkillRows(data?.primitives ?? [], drift),
    drift,
    skipped: data?.skipped ?? [],
    otherOrigins: [],
    ...(data?.extraFiles === undefined ? {} : { extraFiles: data.extraFiles }),
    readFailed,
    folderMissing,
    behind,
    ...(data?.github ? { github: data.github } : {}),
    ...(data?.releaseGitHub ? { releaseGitHub: data.releaseGitHub } : {}),
    ...(data?.latestReleaseGitHub
      ? { latestReleaseGitHub: data.latestReleaseGitHub }
      : {}),
  };
}

/**
 * The lines an empty group shows; null leaves it to the screen. A null read is
 * the failed-read notice's, and a filtered-out group is No filter match's.
 */
export function emptyGroupLines(
  group: string,
  facts: {
    filtered: boolean;
    global: { tools: number; skipped: readonly SkippedEntry[] } | null;
    repositories: number | null;
  },
): Copy[] | null {
  if (facts.filtered) return null;
  if (group === GLOBAL) {
    // With no tool row to open, the line also names each skipped entry.
    return facts.global?.tools === 0
      ? [
          NO_TOOL_DETECTED,
          REREAD_AFTER_TOOL_START,
          ...facts.global.skipped.map(skippedEntryText),
        ]
      : null;
  }
  return facts.repositories === 0 ? [NO_REPOSITORIES] : null;
}

/** The Status hover card: one reason sentence, then the read age; the pane holds the rest. */
export type StatusCard = { reason: Copy | null; readAge: string | null };

/** The reason of a Skills missing or Not updated reading, which names no release. */
function folderReason(row: TargetRow): Copy | null {
  const [missing] = skillsMissingLines(row);
  if (missing !== undefined && row.status?.word === SKILLS_MISSING.word) {
    return missing;
  }
  const [notUpdated] = notUpdatedLines(row);
  if (notUpdated !== undefined && row.status?.word === NOT_UPDATED.word) {
    return notUpdated;
  }
  return null;
}

function statusReason(row: TargetRow): Copy | null {
  if (row.pending) return UNFINISHED_REASONS[row.pending.kind];
  const edited = editedSkills(row.primitives);
  if (
    !row.readFailed &&
    edited.length > 0 &&
    row.status?.word === LOCAL_EDITS.word
  ) {
    return localEditsCardLine(
      edited,
      row.behind ? (row.head?.latestRelease ?? null) : null,
    );
  }
  const folder = folderReason(row);
  if (folder !== null) {
    return row.behind && row.head ? globalBehindLine(folder, row.head) : folder;
  }
  if (row.status?.word === EDITS_IN_HARNESS.word) {
    return copyChipText("edits-in-harness").hint;
  }
  if (row.pinned) return pinnedTagsLine(row.pinned);
  if (row.readFailed) return REPO_NOT_READ;
  if (row.primitives.length === 0 && row.otherOrigins.length > 0) {
    return otherOriginLine(row.otherOrigins);
  }
  const skipped = row.skipped.find(skippedNeedsAttention);
  if (skipped) return skippedEntryReason(skipped);
  if (row.status?.family === "unknown") {
    if (row.drift.timedOut) return TIMED_OUT_HINT;
    return row.drift.checkRan && row.head?.latestRelease === null
      ? LATEST_RELEASE_UNKNOWN
      : UNREACHED_HINT;
  }
  if (!row.head) return null;
  if (row.head.latestRelease === null) return LATEST_RELEASE_UNKNOWN;
  return row.behind ? behindCardLine(row.head) : ON_LATEST_RELEASE;
}

/** `compared` is band 2's line, the screen's oldest reading. */
export function statusCard(
  row: TargetRow,
  compared: string | null,
): StatusCard {
  if (row.folderMissing)
    return { reason: FOLDER_MISSING_REASON, readAge: null };
  if (row.readFailed && row.group === REPOSITORIES) {
    return { reason: REPO_NOT_READ, readAge: null };
  }
  return {
    reason: statusReason(row),
    readAge: row.head ? screenComparedFact(row.head, compared) : null,
  };
}
