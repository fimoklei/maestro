import { type ReactNode, useRef } from "react";
import { FOLDER_LABEL } from "../registry/repositories-copy";
import { LATEST_RELEASE_FACT, RELEASE_FACT } from "../ui/band-copy";
import { DetailPane, type PaneNotice } from "../ui/detail-pane";
import { placeFocus } from "../ui/focus-origin";
import type { FootItem } from "../ui/foot-actions";
import { GitHubFactLink } from "../ui/github-fact-link";
import { GitHubMarkLink } from "../ui/github-mark-link";
import {
  CHANGED_FACT,
  COMPARED_FACT,
  EXTRA_FILES_FACT,
  FOLDER_MISSING_LINE,
  GLOBAL,
  globalLocalEditsLine,
  localEditsLine,
  ORIGIN_NOT_READ,
  otherOriginLine,
  REPO_NOT_READ_LINE,
  REPOSITORY,
  TARGET_LABEL,
} from "./deploy-state-copy";
import { GlobalFolders } from "./global-folders";
import type { DeployStateNotice } from "./notice-copy";
import {
  behindLine,
  changedFact,
  extraFilesFact,
  latestReleaseFact,
  pinnedTagsLine,
  RELEASE_NOT_ADOPTED,
  RETRY_LABELS,
  screenComparedFact,
  unfinishedOperationNotice,
} from "./release-head-copy";
import { SelectedSkills } from "./selected-skills";
import { skippedEntryText } from "./skipped-entry-text";
import { showsReadFailure } from "./target-pane-actions";
import {
  editedSkills,
  type TargetRow,
  undetectedFolderLines,
} from "./target-rows";
import type { SkillsListBasis } from "./use-deployed-skills-list";

// A target's full reading. Presentational: the foot's items arrive as `foot`,
// and the dialogs they open as `dialogs`.
export function TargetDetailPane({
  row,
  position,
  onPage,
  onClose,
  getTriggerElement,
  initialFocus,
  onRetry,
  isRetrying,
  retryFailure,
  compared,
  skillsList,
  foot,
  dialogs,
}: {
  row: TargetRow;
  skillsList: SkillsListBasis;
  position?: { index: number; count: number } | null;
  onPage?: (step: -1 | 1) => void;
  onClose: () => void;
  getTriggerElement: (key: string) => HTMLElement | null;
  initialFocus?: string | null;
  onRetry: () => void;
  isRetrying: boolean;
  /** The last retry's failure, stated in place of the unfinished operation. */
  retryFailure: DeployStateNotice | null;
  /** Band 2's freshness line, so the Compared fact dates the same, oldest reading. */
  compared: string | null;
  foot: FootItem[];
  /** Mounted beside the pane, so a dialog outlives a re-render of its foot. */
  dialogs: ReactNode;
}) {
  const skillsHeading = useRef<HTMLHeadingElement>(null);
  // A failed read's stale record is not stated as current.
  const readFailure = showsReadFailure(row);
  const notice: PaneNotice | null =
    row.pending && !readFailure
      ? {
          content: {
            ...(retryFailure
              ? { ...retryFailure, level: "error" as const }
              : unfinishedOperationNotice(row.pending, row.primitives)),
            action: {
              label: RETRY_LABELS[row.pending.kind],
              onClick: onRetry,
              busy: isRetrying ? row.pending.kind : undefined,
            },
          },
          trigger: retryFailure ? "user-action" : "load",
          retry: true,
        }
      : null;
  const head = row.head;
  const changed = head ? changedFact(head) : null;
  const latestRelease = latestReleaseFact(head);
  const edited = editedSkills(row.primitives);
  // Its sentence names Import local edits, which an operation withholds.
  const importable = edited.length > 0 && row.pending === undefined;
  const plainBehind =
    row.behind && edited.length === 0 && !row.pending && !row.pinned;
  const behind = head && plainBehind ? behindLine(head) : null;
  const why = [
    ...(row.pending ? [] : undetectedFolderLines(row)),
    // Global's rows name each skill and folder; its paragraph counts only.
    ...(importable
      ? [
          row.group === GLOBAL
            ? globalLocalEditsLine(edited.length, row.behind)
            : localEditsLine(edited, row.behind),
        ]
      : []),
    ...(behind === null ? [] : [behind]),
    ...(row.pinned ? [pinnedTagsLine(row.pinned), RELEASE_NOT_ADOPTED] : []),
    ...(row.primitives.length === 0 && row.otherOrigins.length > 0
      ? [otherOriginLine(row.otherOrigins)]
      : []),
    ...(row.github?.kind === "unknown" ? [ORIGIN_NOT_READ] : []),
    ...(readFailure ? [REPO_NOT_READ_LINE] : []),
    ...(row.folderMissing ? [FOLDER_MISSING_LINE] : []),
  ];

  return (
    <>
      <DetailPane
        title={row.name}
        activeKey={row.id}
        position={position}
        onPage={onPage}
        onClose={onClose}
        getTriggerElement={getTriggerElement}
        initialFocus={initialFocus}
        facts={[
          {
            label: TARGET_LABEL,
            value: row.group === GLOBAL ? GLOBAL : REPOSITORY,
          },
          row.path
            ? {
                label: FOLDER_LABEL,
                value: row.path,
                machine: true,
                fullValue: row.path,
                link:
                  row.github?.kind === "link" ? (
                    <GitHubMarkLink
                      page={row.github}
                      name={row.name}
                      focusable
                    />
                  ) : undefined,
              }
            : null,
          head
            ? {
                label: RELEASE_FACT,
                value: (
                  <GitHubFactLink
                    page={row.releaseGitHub}
                    value={head.release}
                  />
                ),
                machine: true,
              }
            : null,
          latestRelease === null
            ? null
            : {
                label: LATEST_RELEASE_FACT,
                value: (
                  <GitHubFactLink
                    page={row.latestReleaseGitHub}
                    value={latestRelease}
                  />
                ),
                machine: true,
              },
          changed === null ? null : { label: CHANGED_FACT, value: changed },
          head
            ? {
                label: COMPARED_FACT,
                value: screenComparedFact(head, compared),
              }
            : null,
          row.extraFiles
            ? {
                label: EXTRA_FILES_FACT,
                value: extraFilesFact(row.extraFiles),
              }
            : null,
        ]}
        paragraph={[...why, ...row.skipped.map(skippedEntryText)]}
        notices={notice ? [notice] : []}
        subList={
          row.folderMissing ||
          (row.readFailed && row.primitives.length === 0) ? undefined : (
            <>
              {row.folders === undefined ? null : (
                <GlobalFolders folders={row.folders} />
              )}
              {/* Keyed: paging to another target opens its list afresh. */}
              <SelectedSkills
                key={row.id}
                row={row}
                basis={skillsList}
                headingRef={skillsHeading}
                onRemoved={() => placeFocus(skillsHeading.current)}
              />
            </>
          )
        }
        foot={foot}
      />
      {dialogs}
    </>
  );
}
