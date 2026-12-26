import type {
  BulkDeployReport,
  DeploySkillError,
  PendingOperation,
  RemoveDeployedSkillError,
  RemovePreflightError,
  RetryTargetOperationError,
  UpdatePreviewError,
  UpdateRunError,
} from "@maestro/core";
import type { EditedKind } from "@maestro/core/reading-order";
import { HttpError } from "../api/http";
import { CHANGE_LOCATION_STEP } from "../settings/settings-copy";
import {
  CREATE_RELEASE,
  DEPLOY_SKILL,
  deployAgainLabel,
  REMOVE_SKILL,
  rereadLabel,
  UPDATE_TARGET,
} from "../ui/control-labels";
import type { NoticeCopy } from "../ui/notice";
import { requestShapeNotice } from "../ui/notice-table";
import { namedList, phrase } from "../ui/phrase";
import { REGISTER_STEP } from "./deploy-state-copy";
import {
  handMadeFallback,
  handMadeNotice,
  handMadeOf,
  WRITE_REFUSAL_STEPS,
  withHandMade,
} from "./hand-made-notice-copy";
import {
  linkedNotice,
  linkedOf,
  NOTHING_WRITTEN,
  unnamedLink,
  withLinked,
} from "./linked-notice-copy";
import { REASON, type ReasonCode, TARGET_BUSY } from "./reason-copy";
import {
  RETRY_DEPLOY,
  RETRY_LABELS,
  RETRY_REMOVAL,
  unfinishedOperationNotice,
} from "./release-head-copy";
import {
  editedKindOf,
  isLocalEditsCode,
  type LocalEditsCode,
  readingOf,
  removalReading,
} from "./removal-reading";
import { unwrittenFoldersStep } from "./remove-edits-notice-copy";
import { SKILL_MARKS, type SkillMark } from "./skill-mark";
import {
  RETRY_UPDATE,
  UPDATE_AGAIN,
  UPDATE_INCOMPLETE_SENTENCE,
} from "./update-target-copy";

export type DeployStateNotice = NoticeCopy;

const reasonOf = (code: ReasonCode): string =>
  readingOf(code, null, REASON).word;

const [NOTHING_DEPLOYED] = WRITE_REFUSAL_STEPS.deploy;
const NOTHING_CHANGED = "Nothing was changed.";

const RECHECK_TARGET = "Deploy to this target again to re-check it.";

const DEPLOY_AGAIN = "then deploy again.";

const CREATE_RELEASE_STEP = `Select ${CREATE_RELEASE} on the Harness screen`;

export const FIX_AND_RELEASE = `Fix the skill in the Harness. ${CREATE_RELEASE_STEP}, ${DEPLOY_AGAIN}`;

const REMOVE_AGAIN = `then select ${REMOVE_SKILL} again.`;

const COPY_PREDATES_TRACKING =
  "This copy predates content tracking, so any change in it is invisible.";

const COPIES_PREDATE_TRACKING =
  "These copies predate content tracking, so any change in them is invisible.";

const MANIFEST_OTHER_SHAPE =
  "Maestro edits that list only, and it found another shape.";

const DELETE_PER_SKILL_DEPENDENCIES =
  "Delete each per-skill dependency on the Harness from apm.yml,";

const PER_SKILL_DEPENDENCY =
  "A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.";

const FILES_MISSING = "apm reported success, but some files are missing.";

const FILES_REMAIN = "apm reported success, but some files remain.";

// Must match the server's timeout on an apm write.
const STOPPED_AFTER = "stopped after 5 minutes.";

const FILES_MAY_REMAIN =
  "Some of the skill's files may still be in the target.";

type Body = Omit<NoticeCopy, "label"> & { message: string };

/** A refused deploy's way out, offered as a button on its bulk Report row. */
export type DeployRecovery = { kind: "update-target"; label: string };

const UPDATE_TO_LATEST = `Select ${UPDATE_TARGET} to update this target to the latest release.`;

const REPLACE_EDITS: Record<EditedKind, string> = {
  "local-edits":
    "Deploy this skill again to replace the local edits with the latest release.",
  "edits-in-harness":
    "Deploy this skill again to replace the edits with the latest release.",
};

const UNDO_EDITS: Record<EditedKind, string> = {
  "local-edits": "Undo the local edits in the deployed files,",
  "edits-in-harness": "Undo the edits in the deployed files,",
};

const UPDATE_TARGET_RECOVERY: DeployRecovery = {
  kind: "update-target",
  label: UPDATE_TARGET,
};

// Kept apart from REASON because codes shared by deploy and removal state
// their own way through (#684). Keyed by core's unions, so a new code fails typecheck.
const DEPLOY: Record<DeploySkillError, Body & { recovery?: DeployRecovery }> = {
  "unsupported-primitive-type": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Maestro deploys skills only. Select a skill, then deploy again.",
    detail: "Hooks and MCP servers stay in the Harness.",
  },
  "invalid-name": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Rename the skill in the Harness, then deploy again.",
    detail: "A skill name uses lowercase letters, digits and single hyphens.",
  },
  "unknown-skill": {
    wholeRun: NOTHING_DEPLOYED,
    message: `Select ${rereadLabel("Skills")}, then select the skill again.`,
  },
  "inventory-not-configured": {
    wholeRun: NOTHING_DEPLOYED,
    message: `${CHANGE_LOCATION_STEP}, ${DEPLOY_AGAIN}`,
  },
  "inventory-unreadable": {
    wholeRun: NOTHING_DEPLOYED,
    message: `Select ${rereadLabel("Skills")}, then deploy again.`,
  },
  "repo-not-registered": {
    wholeRun: NOTHING_DEPLOYED,
    message: `${REGISTER_STEP}, then deploy again.`,
  },
  "inventory-origin-unavailable": {
    wholeRun: NOTHING_DEPLOYED,
    message:
      "Point your clone's origin at its GitHub repository, then deploy again.",
    detail: "A deploy takes the skill from a GitHub tag, over https or ssh.",
  },
  "no-published-tag": {
    wholeRun: NOTHING_DEPLOYED,
    message: `${CREATE_RELEASE_STEP}, ${DEPLOY_AGAIN}`,
    detail: "A deploy takes the skill from a published tag.",
  },
  "local-diverged-from-tag": {
    wholeRun: NOTHING_DEPLOYED,
    message: `${CREATE_RELEASE_STEP}, ${DEPLOY_AGAIN}`,
    detail: "A deploy takes the latest release, not the Harness copy.",
  },
  "target-behind-release": {
    message: UPDATE_TO_LATEST,
    recovery: UPDATE_TARGET_RECOVERY,
  },
  "deployed-diverged-from-lock": {
    message: REPLACE_EDITS["local-edits"],
  },
  "deployed-unverifiable": {
    message:
      "Deploy this skill again to replace this copy with the latest release.",
    detail: COPY_PREDATES_TRACKING,
  },
  "deployed-unreadable": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Make the deployed copy readable, then deploy again.",
    detail: "Its permissions or its shape blocked the check.",
  },
  "lockfile-malformed": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Repair or delete apm.lock.yaml in the target, then deploy again.",
    detail:
      "The file is present but doesn't parse, so the target's state is unknown.",
  },
  "deploy-in-progress": {
    wholeRun: NOTHING_DEPLOYED,
    message:
      "Wait for the running deploy on this target to finish, then deploy again.",
  },
  "ref-unresolvable": {
    wholeRun: NOTHING_DEPLOYED,
    message:
      "Leave one entry for the Harness in apm.lock.yaml, then deploy again.",
    detail: "The target's record names more than one, or names no release.",
  },
  "not-at-target-release": {
    message: UPDATE_TO_LATEST,
    recovery: UPDATE_TARGET_RECOVERY,
  },
  "target-pinned-per-skill": {
    wholeRun: NOTHING_DEPLOYED,
    message: `Select ${REMOVE_SKILL} for each skill on the Deploy-state screen. Then select ${DEPLOY_SKILL} to put them on one release.`,
    detail: "This target holds skills from separate deployments.",
  },
  "manifest-not-recognised": {
    wholeRun: NOTHING_DEPLOYED,
    message:
      "Leave one dependency on the Harness with a skills list in apm.yml, then deploy again.",
    detail: MANIFEST_OTHER_SHAPE,
  },
  "manifest-legacy-entry": {
    wholeRun: NOTHING_DEPLOYED,
    message: `${DELETE_PER_SKILL_DEPENDENCIES} ${DEPLOY_AGAIN}`,
    detail: PER_SKILL_DEPENDENCY,
  },
  "operation-unfinished": {
    wholeRun: NOTHING_DEPLOYED,
    message:
      "Open the target on the Deploy-state screen and finish the earlier change, then deploy again.",
    detail: "An earlier change on this target didn't finish.",
  },
  "deploy-incomplete": {
    message: `Some deployed skills are missing from the target. Open the target on the Deploy-state screen and select ${RETRY_DEPLOY}.`,
    detail: FILES_MISSING,
  },
  "no-supported-tool": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Install Claude Code or Codex, then deploy again.",
    detail: "A global deploy puts skills into Claude Code or Codex.",
  },
  "auth-required": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Set up GitHub access in git, then deploy again.",
    detail: "GitHub refused the download.",
  },
  "destination-symlinked": {
    wholeRun: NOTHING_WRITTEN,
    message: unnamedLink(DEPLOY_AGAIN),
  },
  "hand-made-skill-folder": handMadeFallback(
    "deploy",
    ...WRITE_REFUSAL_STEPS.deploy,
  ),
  "tag-check-timed-out": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Check your network connection, then deploy again.",
    detail: "The latest release didn't load within 1 minute.",
  },
  "deploy-timed-out": {
    message: `The deploy ${STOPPED_AFTER} On the Deploy-state screen, select ${RETRY_DEPLOY}.`,
    detail: "Some deployed skills may be missing from the target.",
  },
  "deploy-failed": {
    message: `The deploy didn't finish. On the Deploy-state screen, select ${RETRY_DEPLOY}.`,
    detail: "Some of the skill's files may be in the target.",
  },
  "deploy-not-started": {
    wholeRun: NOTHING_DEPLOYED,
    message: `Select ${DEPLOY_SKILL} on the Skills screen to try again.`,
  },
};

type RemoveCode = RemoveDeployedSkillError | RemovePreflightError;

const NOT_REMOVED: Record<LocalEditsCode, string> = {
  "deployed-diverged-from-lock": "The skill wasn't removed.",
  "deployed-diverged-pinned-per-skill": "The skill wasn't removed.",
  "kept-diverged-from-lock": "Nothing was removed.",
};

const REMOVE: Record<Exclude<RemoveCode, LocalEditsCode>, Body> = {
  "unsupported-primitive-type": {
    message:
      "Nothing was removed. Maestro removes skills only. Select a skill, then remove again.",
  },
  "invalid-name": {
    message:
      "Nothing was removed. A skill name uses lowercase letters, digits and single hyphens.",
  },
  "repo-not-registered": {
    message: `${REGISTER_STEP}, then remove again.`,
  },
  "no-supported-tool": {
    message:
      "Neither Claude Code nor Codex is on this machine. There is nothing here to remove.",
  },
  "not-deployed": {
    message: `Nothing was removed. Select ${rereadLabel("Deploy-state")} on the Deploy-state screen to read the list again.`,
  },
  "lockfile-malformed": {
    message: "Repair or delete apm.lock.yaml in the target, then remove again.",
    detail:
      "The file is present but doesn't parse, so nothing can name what to remove.",
  },
  "ref-unresolvable": {
    message:
      "A removal could delete the wrong package. Deploy the skill again to restore a readable entry.",
    detail:
      "Its reference doesn't point at this skill the way a Maestro deploy would.",
  },
  "deployed-unreadable": {
    message:
      "Nothing can say what a removal would delete. Make the deployed copy readable, then remove again.",
  },
  "cost-not-acknowledged": {
    message: `Nothing was removed. A copy changed after the check. Read the list again, then select ${REMOVE_SKILL}.`,
  },
  "remove-in-progress": {
    message:
      "A removal is still running on this target. Wait for it to finish.",
  },
  "manifest-not-recognised": {
    message:
      "Nothing was removed. Leave one dependency on the Harness with a skills list in apm.yml, then remove the skill again.",
    detail: MANIFEST_OTHER_SHAPE,
  },
  "manifest-legacy-entry": {
    message: `Nothing was removed. ${DELETE_PER_SKILL_DEPENDENCIES} then remove the skill again.`,
    detail: PER_SKILL_DEPENDENCY,
  },
  "operation-unfinished": {
    message:
      "An earlier change on this target didn't finish. Open the target on the Deploy-state screen and finish that change, then remove the skill again.",
  },
  "destination-symlinked": {
    message: `Nothing was removed. ${unnamedLink(REMOVE_AGAIN)}`,
  },
  "hand-made-skill-folder": handMadeFallback(
    "remove",
    ...WRITE_REFUSAL_STEPS.remove,
  ),
  "remove-incomplete": {
    message: `The skill's files are still in the target. Select ${RETRY_REMOVAL} to run the same removal again.`,
    detail: FILES_REMAIN,
  },
  "remove-timed-out": {
    message: `The removal ${STOPPED_AFTER} On the Deploy-state screen, select ${RETRY_REMOVAL}.`,
    detail: FILES_MAY_REMAIN,
  },
  // No operation was kept, so there is nothing to retry: the reader starts over.
  "remove-timed-out-unrecorded": {
    message: `The removal ${STOPPED_AFTER} Select ${REMOVE_SKILL} to start it again.`,
    detail: FILES_MAY_REMAIN,
  },
  "remove-failed": {
    message:
      "The copy may be gone or may still be there. Confirm the removal again to delete whatever is left.",
    detail: "The removal ran but proved nothing.",
  },
  "preflight-failed": {
    message: "Make the deployed copy readable, then start the removal again.",
  },
};

const UNKNOWN_DETAIL =
  "A dropped connection, or a failure this version of Maestro doesn't name.";

// A failure with no code — a dropped connection, or a code this build predates.
const UNKNOWN_DEPLOY: DeployStateNotice = {
  label: "Deploy outcome unknown",
  message: `Nothing confirmed the deploy. ${RECHECK_TARGET}`,
  detail: UNKNOWN_DETAIL,
};

const UNKNOWN_REMOVE: DeployStateNotice = {
  label: "Removal outcome unknown",
  message:
    "Nothing confirmed the removal. Check the target on the Deploy-state screen to see whether the skill is still deployed.",
  detail: UNKNOWN_DETAIL,
};

const UNKNOWN_UPDATE: DeployStateNotice = {
  label: "Preview outcome unknown",
  message: `Nothing was changed. Wait a moment, ${UPDATE_AGAIN}`,
  detail: UNKNOWN_DETAIL,
};

// The target may hold a partial update, so this sends the reader to the card.
const UNKNOWN_UPDATE_RUN: DeployStateNotice = {
  label: "Update outcome unknown",
  message: `Nothing confirmed the update. Check the target on the Deploy-state screen, ${UPDATE_AGAIN}`,
  detail: UNKNOWN_DETAIL,
};

// Global: nothing read the folders back, so any of them may have changed.
const UNKNOWN_GLOBAL_UPDATE_RUN: DeployStateNotice = {
  label: UNKNOWN_UPDATE_RUN.label,
  message: "Maestro couldn't confirm that the update finished.",
  detail: `Some folders may have changed. Check them on the Deploy-state screen, ${UPDATE_AGAIN}`,
};

const UPDATE_PREVIEW: Record<UpdatePreviewError, Body> = {
  "repo-not-registered": {
    message: `${REGISTER_STEP}, ${UPDATE_AGAIN}`,
  },
  "no-supported-tool": {
    message:
      "Neither Claude Code nor Codex is on this machine. There is nothing here to update.",
  },
  "not-deployed": {
    message: `This target follows no release. Select ${DEPLOY_SKILL} on Skills to put one on it.`,
  },
  "lockfile-malformed": {
    message: `Repair or delete apm.lock.yaml in the target, ${UPDATE_AGAIN}`,
    detail:
      "The file is present but doesn't parse, so the target's state is unknown.",
  },
  "deployed-unreadable": {
    message: `Nothing was changed. Make the deployed copy readable, ${UPDATE_AGAIN}`,
    detail: "Its permissions or its shape blocked the check.",
  },
  "inventory-not-configured": {
    message: `${CHANGE_LOCATION_STEP}, ${UPDATE_AGAIN}`,
  },
  "inventory-unreadable": {
    message: `Select ${rereadLabel("Inventory")} on the Harness location screen, ${UPDATE_AGAIN}`,
  },
  "no-published-tag": {
    message: `${CREATE_RELEASE_STEP}, ${UPDATE_AGAIN}`,
    detail: "An update moves the target to a published tag.",
  },
  "inventory-origin-unavailable": {
    message: `Point your clone's origin at its GitHub repository, ${UPDATE_AGAIN}`,
    detail: "An update takes the skill from a GitHub tag, over https or ssh.",
  },
  "ref-unresolvable": {
    message: `Nothing was changed. Leave one entry for the Harness in apm.lock.yaml, ${UPDATE_AGAIN}`,
    detail: "The target's record names more than one, or names no release.",
  },
  "skill-not-in-release": {
    message: `The latest release doesn't hold this skill. ${CREATE_RELEASE_STEP}, ${DEPLOY_AGAIN}`,
    detail: "Nothing was changed, and the target keeps its own release.",
  },
  "destination-symlinked": {
    message: `Nothing was written. ${unnamedLink(UPDATE_AGAIN)}`,
  },
  "hand-made-skill-folder": handMadeFallback(
    "update",
    ...WRITE_REFUSAL_STEPS.update,
  ),
  "preview-failed": {
    message: `Nothing was changed. Wait a moment, ${UPDATE_AGAIN}`,
  },
};

const UPDATE: Record<UpdateRunError, Body> = {
  ...UPDATE_PREVIEW,
  "status-out-of-date": {
    message: `Nothing was changed. The target changed after the preview. Select ${UPDATE_TARGET} again.`,
  },
  "update-in-progress": {
    message:
      "An update is still running on this target. Wait for it to finish.",
  },
  "operation-unfinished": {
    message: `An earlier change on this target didn't finish. Open the target on the Deploy-state screen and finish that change, then select ${UPDATE_TARGET} again.`,
  },
  "deployed-diverged-from-lock": {
    message: `Nothing was changed. Select ${UPDATE_TARGET} again to review the local edits before updating.`,
  },
  "deployed-unverifiable": {
    message: `Nothing was changed. Select ${UPDATE_TARGET} again to review the unverified copies before updating.`,
    detail: COPIES_PREDATE_TRACKING,
  },
  "manifest-not-recognised": {
    message: `Nothing was changed. Leave one dependency on the Harness with a skills list in apm.yml, ${UPDATE_AGAIN}`,
    detail: MANIFEST_OTHER_SHAPE,
  },
  "manifest-legacy-entry": {
    message: `Nothing was changed. ${DELETE_PER_SKILL_DEPENDENCIES} ${UPDATE_AGAIN}`,
    detail: PER_SKILL_DEPENDENCY,
  },
  "update-incomplete": {
    message: UPDATE_INCOMPLETE_SENTENCE,
    detail: FILES_MISSING,
  },
  "update-timed-out": {
    message: `The update ${STOPPED_AFTER} Select ${RETRY_UPDATE} to run it again.`,
    detail: "Some skills may still be on the earlier release.",
  },
  "update-failed": {
    message: `Nothing proved the update finished. Check the target on the Deploy-state screen, ${UPDATE_AGAIN}`,
  },
};

// Required return, never `?? error.message`: an uncovered code would otherwise
// render the wrapper's own "Request failed with status 422." on screen.
function noticeFor(
  bodies: Partial<Record<string, Body>>,
  error: unknown,
  fallback: DeployStateNotice,
): DeployStateNotice {
  if (!(error instanceof HttpError) || error.code === undefined) {
    return fallback;
  }
  const requestShape = requestShapeNotice(error);
  if (requestShape) {
    const { level: _level, ...notice } = requestShape;
    return notice;
  }
  // The server's code as sent: one this build cannot name reads undefined
  // and takes the fallback below.
  const label = reasonOf(error.code as ReasonCode);
  const body = bodies[error.code];
  return label === undefined || body === undefined
    ? fallback
    : { label, ...body };
}

type DeployRefusal = BulkDeployReport["failed"][number];

/** The whole notice for one deploy code, as a bulk run reports it. */
export function deployNoticeFor(
  { error: code, names, linked, handMade }: DeployRefusal,
  mark: SkillMark | null,
): DeployStateNotice {
  const { recovery: _recovery, ...body } = DEPLOY[code];
  const notice = { label: reasonOf(code), ...body };
  if (code === "deployed-diverged-from-lock") {
    const edited = editedKindOf(mark);
    return {
      label: SKILL_MARKS[edited].word,
      message: REPLACE_EDITS[edited],
    };
  }
  if (code === "hand-made-skill-folder") {
    return handMadeNotice(
      "deploy",
      handMade,
      names,
      ...WRITE_REFUSAL_STEPS.deploy,
    );
  }
  return code === "destination-symlinked" && linked !== undefined
    ? linkedNotice(linked, NOTHING_WRITTEN, DEPLOY_AGAIN)
    : notice;
}

/** The row button a bulk Report offers for one refused deploy, if any. */
export function deployRecoveryFor(
  code: DeploySkillError,
): DeployRecovery | null {
  return DEPLOY[code].recovery ?? null;
}

/** A held bulk deploy row, naming each skill whose copy its Deploy again replaces. */
export function deployAttentionNotice(
  row: BulkDeployReport["attention"][number],
  mark: SkillMark | null,
): DeployStateNotice {
  const copies = row.blockingCopies ?? [];
  const own = copies.every((copy) => copy.name === row.name);
  const notice = deployNoticeFor(
    { error: row.error, names: [row.name] },
    own ? mark : null,
  );
  if (own) {
    return notice;
  }
  const edited = copies
    .filter((copy) => copy.verdict === "local-edits")
    .map((copy) => copy.name);
  const unverified = copies
    .filter((copy) => copy.verdict === "unverified")
    .map((copy) => copy.name);
  const select = `Select ${deployAgainLabel(row.name)}`;
  if (unverified.length === 0) {
    const one = edited.length === 1;
    return {
      ...notice,
      message: phrase`${namedList(edited)} ${one ? "has" : "have"} local edits. ${select} to replace ${one ? "its" : "their"} edits with the latest release.`,
    };
  }
  if (edited.length === 0) {
    const one = unverified.length === 1;
    return {
      ...notice,
      message: phrase`${namedList(unverified)} ${one ? "is" : "are"} unverified. ${select} to replace ${one ? "its copy" : "their copies"} with the latest release.`,
      detail: one ? COPY_PREDATES_TRACKING : COPIES_PREDATE_TRACKING,
    };
  }
  return {
    ...notice,
    message: phrase`${namedList(edited)} ${edited.length === 1 ? "has" : "have"} local edits. ${namedList(unverified)} ${unverified.length === 1 ? "is" : "are"} unverified. ${select} to replace their copies with the latest release.`,
  };
}

/** The whole notice for a refused or failed deploy. */
export function deployNotice(
  error: unknown,
  mark: SkillMark | null,
  names: string[],
): DeployStateNotice {
  return error instanceof HttpError && Object.hasOwn(DEPLOY, error.code ?? "")
    ? // Object.hasOwn above proves the code is a key of DEPLOY.
      deployNoticeFor(
        {
          error: error.code as DeploySkillError,
          names,
          linked: linkedOf(error),
          handMade: handMadeOf(error),
        },
        mark,
      )
    : noticeFor(DEPLOY, error, UNKNOWN_DEPLOY);
}

const withFolders = (
  notice: DeployStateNotice,
  error: unknown,
  write: "update" | "remove",
): DeployStateNotice =>
  withHandMade(
    withLinked(notice, error, ...WRITE_REFUSAL_STEPS[write]),
    error,
    write,
  );

/** The whole notice for a refused Update preview. */
export function updatePreviewNotice(error: unknown): DeployStateNotice {
  return withFolders(
    noticeFor(UPDATE_PREVIEW, error, UNKNOWN_UPDATE),
    error,
    "update",
  );
}

/** The whole notice for a refused or failed Update. */
export function updateNotice(error: unknown): DeployStateNotice {
  return withFolders(
    noticeFor(UPDATE, error, UNKNOWN_UPDATE_RUN),
    error,
    "update",
  );
}

/** A failed Global update; `unknown` where nothing proved what it did. */
export function globalUpdateNotice(error: unknown): {
  notice: DeployStateNotice;
  unknown: boolean;
} {
  const notice = updateNotice(error);
  return notice.label === UNKNOWN_UPDATE_RUN.label
    ? { notice: UNKNOWN_GLOBAL_UPDATE_RUN, unknown: true }
    : { notice, unknown: false };
}

/** The whole notice for a refused or failed removal. */
export function removeNotice(
  error: unknown,
  mark: SkillMark | null,
): DeployStateNotice {
  const code = error instanceof HttpError ? (error.code ?? "") : "";
  if (isLocalEditsCode(code)) {
    const { word, step } = removalReading(code, mark);
    return {
      label: word,
      message: unwrittenFoldersStep(error) ?? `${NOT_REMOVED[code]} ${step}`,
    };
  }
  return withFolders(noticeFor(REMOVE, error, UNKNOWN_REMOVE), error, "remove");
}

type RetriedOperation = Pick<PendingOperation, "kind" | "release">;

const RETRY_NOUNS: Record<
  PendingOperation["kind"],
  { name: string; noun: string }
> = {
  deploy: { name: "Deploy", noun: "deploy" },
  remove: { name: "Removal", noun: "removal" },
  update: { name: "Update", noun: "update" },
};

function retryCopy(
  error: unknown,
  operation: RetriedOperation,
  mark: SkillMark | null,
): Record<RetryTargetOperationError, DeployStateNotice> {
  const retry = RETRY_LABELS[operation.kind];
  const edited = editedKindOf(mark);
  const { name, noun } = RETRY_NOUNS[operation.kind];
  const again = `then select ${retry} again.`;
  const linked = linkedOf(error);
  return {
    "repo-not-registered": {
      label: REASON["repo-not-registered"],
      wholeRun: NOTHING_CHANGED,
      message: `${REGISTER_STEP}, ${again}`,
    },
    "nothing-to-retry": {
      label: "Change already finished",
      wholeRun: NOTHING_CHANGED,
      message: "The earlier change on this target already finished.",
    },
    "retry-in-progress": {
      label: TARGET_BUSY,
      wholeRun: NOTHING_CHANGED,
      message: `Wait for the running change to finish, ${again}`,
    },
    "deployed-diverged-from-lock": {
      label: SKILL_MARKS[edited].word,
      wholeRun: NOTHING_CHANGED,
      message: `${UNDO_EDITS[edited]} ${again}`,
    },
    "deployed-unverifiable": {
      label: REASON["deployed-unverifiable"],
      wholeRun: NOTHING_CHANGED,
      message: `Delete the unverified copies in the target, ${again}`,
      detail: COPIES_PREDATE_TRACKING,
    },
    "deployed-unreadable": {
      label: REASON["deployed-unreadable"],
      wholeRun: NOTHING_CHANGED,
      message: `Make the deployed copy readable, ${again}`,
      detail: "Its permissions or its shape blocked the check.",
    },
    "lockfile-malformed": {
      label: REASON["lockfile-malformed"],
      wholeRun: NOTHING_CHANGED,
      message: `Repair or delete apm.lock.yaml in the target, ${again}`,
      detail:
        "The file is present but doesn't parse, so the target's state is unknown.",
    },
    "destination-symlinked":
      linked === undefined
        ? {
            label: REASON["destination-symlinked"],
            wholeRun: NOTHING_CHANGED,
            message: unnamedLink(again),
          }
        : linkedNotice(linked, NOTHING_CHANGED, again),
    "hand-made-skill-folder": handMadeNotice(
      operation.kind,
      handMadeOf(error),
      [],
      NOTHING_CHANGED,
      again,
    ),
    "manifest-not-recognised": {
      label: REASON["manifest-not-recognised"],
      wholeRun: NOTHING_CHANGED,
      message: `Leave one dependency on the Harness with a skills list in apm.yml, ${again}`,
      detail: MANIFEST_OTHER_SHAPE,
    },
    "manifest-legacy-entry": {
      label: REASON["manifest-legacy-entry"],
      wholeRun: NOTHING_CHANGED,
      message: `${DELETE_PER_SKILL_DEPENDENCIES} ${again}`,
      detail: PER_SKILL_DEPENDENCY,
    },
    "retry-incomplete": {
      label: `${name} still incomplete`,
      message: unfinishedOperationNotice(operation).message,
      detail: FILES_MISSING,
    },
    "retry-timed-out": {
      label: `${name} timed out`,
      message: `The ${noun} ${STOPPED_AFTER} Select ${retry} to run it again.`,
    },
    "retry-failed": {
      label: `${name} outcome unknown`,
      message: `Nothing proved the ${noun} finished. Select ${retry} to run it again.`,
    },
  };
}

/** The whole notice for a failed retry of an unfinished operation. */
export function retryNotice(
  error: unknown,
  operation: RetriedOperation,
  mark: SkillMark | null,
): DeployStateNotice {
  const copy = retryCopy(error, operation, mark);
  if (error instanceof HttpError) {
    const requestShape = requestShapeNotice(error);
    if (requestShape) {
      const { level: _level, ...notice } = requestShape;
      return notice;
    }
    if (Object.hasOwn(copy, error.code ?? "")) {
      // Object.hasOwn above proves the code is a key of the table.
      return copy[error.code as RetryTargetOperationError];
    }
  }
  return { ...copy["retry-failed"], detail: UNKNOWN_DETAIL };
}
