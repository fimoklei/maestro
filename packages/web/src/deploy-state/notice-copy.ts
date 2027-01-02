import type {
  BulkDeployReport,
  DeploySkillError,
  PendingOperation,
  RetryTargetOperationError,
} from "@maestro/core";
import type { EditedKind } from "@maestro/core/reading-order";
import { HttpError } from "../api/http";
import { CHANGE_LOCATION_STEP } from "../settings/settings-copy";
import {
  CREATE_RELEASE,
  DEPLOY_SKILL,
  OVERWRITE_AND_DEPLOY,
  REMOVE_SKILL,
  rereadLabel,
  UPDATE_TARGET,
} from "../ui/control-labels";
import type { NoticeCopy, NoticeWords } from "../ui/notice";
import { requestShapeNotice } from "../ui/notice-table";
import { namedList, phrase } from "../ui/phrase";
import { REGISTER_STEP } from "./deploy-state-copy";
import {
  receiptFallback,
  receiptNotice,
  receiptOf,
} from "./deployment-receipt-notice-copy";
import {
  handMadeFallback,
  handMadeNotice,
  handMadeOf,
  WRITE_REFUSAL_STEPS,
} from "./hand-made-notice-copy";
import {
  linkedNotice,
  linkedOf,
  NOTHING_WRITTEN,
  unnamedLink,
} from "./linked-notice-copy";
import { REASON, type ReasonCode, TARGET_BUSY } from "./reason-copy";
import {
  RETRY_DEPLOY,
  RETRY_LABELS,
  unfinishedOperationNotice,
} from "./release-head-copy";
import { editedKindOf, readingOf } from "./removal-reading";
import { SKILL_MARKS, type SkillMark } from "./skill-mark";
import { UPDATE_INCOMPLETE_SENTENCE } from "./update-target-copy";

export type DeployStateNotice = NoticeCopy;

const reasonOf = (code: ReasonCode): string =>
  readingOf(code, null, REASON).word;

const [NOTHING_DEPLOYED] = WRITE_REFUSAL_STEPS.deploy;
const [NOTHING_CHANGED] = WRITE_REFUSAL_STEPS.update;

export const RETRY_ON_DEPLOY_STATE: Record<PendingOperation["kind"], string> = {
  deploy: `then select ${RETRY_LABELS.deploy} on the Deploy-state screen.`,
  remove: `then select ${RETRY_LABELS.remove} on the Deploy-state screen.`,
  update: `then select ${RETRY_LABELS.update} on the Deploy-state screen.`,
};

const RECHECK_TARGET = "Deploy to this target again to re-check it.";

export const DEPLOY_AGAIN = "then deploy again.";

export const CREATE_RELEASE_STEP = `Select ${CREATE_RELEASE} on the Harness screen`;

export const FIX_AND_RELEASE = `Fix the skill in the Harness. ${CREATE_RELEASE_STEP}, ${DEPLOY_AGAIN}`;

const COPY_PREDATES_TRACKING =
  "This copy predates content tracking, so any change in it is invisible.";

export const COPIES_PREDATE_TRACKING =
  "These copies predate content tracking, so any change in them is invisible.";

export const DELETE_PER_SKILL_DEPENDENCIES =
  "Delete each per-skill dependency on the Harness from apm.yml,";

export const PER_SKILL_DEPENDENCY =
  "A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.";

// Must match the server's timeout on an apm write.
export const STOPPED_AFTER = "stopped after 5 minutes.";

export type Body = Omit<NoticeCopy, "label"> & { message: string };

/** A refused deploy's way out, offered as a button on its bulk Report row. */
export type DeployRecovery = { kind: "update-target"; label: string };

const UPDATE_TO_LATEST = `Select ${UPDATE_TARGET} to update this target to the latest release.`;

const DEPLOY_THIS_SKILL_AGAIN = "Deploy this skill again";
const SELECT_OVERWRITE = `Select ${OVERWRITE_AND_DEPLOY}`;

const replaceEdits = (step: string): Record<EditedKind, string> => ({
  "local-edits": `${step} to replace the local edits with the latest release.`,
  "edits-in-harness": `${step} to replace the edits with the latest release.`,
});

const replaceCopy = (step: string) =>
  `${step} to replace this copy with the latest release.`;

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
  },
  "no-published-tag": {
    wholeRun: NOTHING_DEPLOYED,
    message: `${CREATE_RELEASE_STEP}, ${DEPLOY_AGAIN}`,
  },
  "local-diverged-from-tag": {
    wholeRun: NOTHING_DEPLOYED,
    message: `${CREATE_RELEASE_STEP}, ${DEPLOY_AGAIN}`,
  },
  "target-behind-release": {
    message: UPDATE_TO_LATEST,
    recovery: UPDATE_TARGET_RECOVERY,
  },
  "deployed-diverged-from-lock": {
    message: replaceEdits(DEPLOY_THIS_SKILL_AGAIN)["local-edits"],
  },
  "deployed-unverifiable": {
    message: replaceCopy(DEPLOY_THIS_SKILL_AGAIN),
    detail: COPY_PREDATES_TRACKING,
  },
  "deployed-unreadable": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Make the deployed copy readable, then deploy again.",
  },
  "lockfile-malformed": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Repair or delete apm.lock.yaml in the target, then deploy again.",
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
  },
  "manifest-not-recognised": {
    wholeRun: NOTHING_DEPLOYED,
    message:
      "Leave one dependency on the Harness with a skills list in apm.yml, then deploy again.",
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
  },
  "deploy-incomplete": {
    message: `Some deployed skills are missing from the target. Open the target on the Deploy-state screen and select ${RETRY_DEPLOY}.`,
  },
  "no-supported-tool": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Install Claude Code or Codex, then deploy again.",
  },
  "auth-required": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Set up GitHub access in git, then deploy again.",
  },
  "destination-symlinked": {
    wholeRun: NOTHING_WRITTEN,
    message: unnamedLink(DEPLOY_AGAIN),
  },
  "hand-made-skill-folder": handMadeFallback(
    "deploy",
    ...WRITE_REFUSAL_STEPS.deploy,
  ),
  "deployment-receipt-refused": receiptFallback(
    NOTHING_DEPLOYED,
    RETRY_ON_DEPLOY_STATE.deploy,
  ),
  "tag-check-timed-out": {
    wholeRun: NOTHING_DEPLOYED,
    message: "Check your network connection, then deploy again.",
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

// A failure with no code — a dropped connection, or a code this build predates.
const UNKNOWN_DEPLOY: DeployStateNotice = {
  label: "Deploy outcome unknown",
  message: `Nothing confirmed the deploy. ${RECHECK_TARGET}`,
};

// Required return, never `?? error.message`: an uncovered code would otherwise
// render the wrapper's own "Request failed with status 422." on screen.
export function noticeFor(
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
  { error: code, names, linked, handMade, deploymentReceipt }: DeployRefusal,
  mark: SkillMark | null,
): DeployStateNotice {
  const { recovery: _recovery, ...body } = DEPLOY[code];
  const notice = { label: reasonOf(code), ...body };
  if (code === "deployed-diverged-from-lock") {
    const edited = editedKindOf(mark);
    return {
      label: SKILL_MARKS[edited].word,
      message: replaceEdits(DEPLOY_THIS_SKILL_AGAIN)[edited],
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
  if (code === "deployment-receipt-refused") {
    return receiptNotice(
      deploymentReceipt,
      NOTHING_DEPLOYED,
      RETRY_ON_DEPLOY_STATE.deploy,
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

export type HeldRow = BulkDeployReport["attention"][number] &
  Pick<DeployRefusal, "linked" | "handMade" | "deploymentReceipt">;

/** Why one row of a bulk deploy was held, naming each skill whose copy its button replaces. */
export function deployAttentionNotice(
  row: HeldRow,
  mark: SkillMark | null,
): DeployStateNotice {
  const copies = row.blockingCopies ?? [];
  const own = copies.every((copy) => copy.name === row.name);
  const notice = deployNoticeFor(
    { ...row, names: [row.name] },
    own ? mark : null,
  );
  if (own) {
    const message =
      row.copyReceipt === undefined ? null : ownCopyStep(row.error, mark);
    return message === null ? notice : { ...notice, message };
  }
  const edited = copies
    .filter((copy) => copy.verdict === "local-edits")
    .map((copy) => copy.name);
  const unverified = copies
    .filter((copy) => copy.verdict === "unverified")
    .map((copy) => copy.name);
  if (unverified.length === 0) {
    const one = edited.length === 1;
    return {
      ...notice,
      message: phrase`${namedList(edited)} ${one ? "has" : "have"} local edits. ${SELECT_OVERWRITE} to replace ${one ? "its" : "their"} edits with the latest release.`,
    };
  }
  if (edited.length === 0) {
    const one = unverified.length === 1;
    return {
      ...notice,
      message: phrase`${namedList(unverified)} ${one ? "is" : "are"} unverified. ${SELECT_OVERWRITE} to replace ${one ? "its copy" : "their copies"} with the latest release.`,
      detail: one ? COPY_PREDATES_TRACKING : COPIES_PREDATE_TRACKING,
    };
  }
  return {
    ...notice,
    message: phrase`${namedList(edited)} ${edited.length === 1 ? "has" : "have"} local edits. ${namedList(unverified)} ${unverified.length === 1 ? "is" : "are"} unverified. ${SELECT_OVERWRITE} to replace their copies with the latest release.`,
  };
}

function ownCopyStep(
  error: DeploySkillError,
  mark: SkillMark | null,
): string | null {
  if (error === "deployed-diverged-from-lock") {
    return replaceEdits(SELECT_OVERWRITE)[editedKindOf(mark)];
  }
  return error === "deployed-unverifiable"
    ? replaceCopy(SELECT_OVERWRITE)
    : null;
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
          deploymentReceipt: receiptOf(error),
        },
        mark,
      )
    : noticeFor(DEPLOY, error, UNKNOWN_DEPLOY);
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
): Record<RetryTargetOperationError, NoticeWords> {
  const retry = RETRY_LABELS[operation.kind];
  const edited = editedKindOf(mark);
  const { name, noun } = RETRY_NOUNS[operation.kind];
  const again = `then select ${retry} again.`;
  const linked = linkedOf(error);
  const folderOutcome =
    operation.kind === "update" ? undefined : NOTHING_CHANGED;
  return {
    "repo-not-registered": {
      label: REASON["repo-not-registered"],
      wholeRun: NOTHING_CHANGED,
      message: `${REGISTER_STEP}, ${again}`,
    },
    "nothing-to-retry": {
      label: "Change already finished",
      wholeRun: NOTHING_CHANGED,
      message: null,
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
    },
    "lockfile-malformed": {
      label: REASON["lockfile-malformed"],
      wholeRun: NOTHING_CHANGED,
      message: `Repair or delete apm.lock.yaml in the target, ${again}`,
    },
    "destination-symlinked":
      linked === undefined
        ? {
            label: REASON["destination-symlinked"],
            wholeRun: folderOutcome,
            message: unnamedLink(again),
          }
        : linkedNotice(linked, folderOutcome, again),
    "hand-made-skill-folder": handMadeNotice(
      operation.kind,
      handMadeOf(error),
      [],
      folderOutcome,
      again,
    ),
    "manifest-not-recognised": {
      label: REASON["manifest-not-recognised"],
      wholeRun: NOTHING_CHANGED,
      message: `Leave one dependency on the Harness with a skills list in apm.yml, ${again}`,
    },
    "manifest-legacy-entry": {
      label: REASON["manifest-legacy-entry"],
      wholeRun: NOTHING_CHANGED,
      message: `${DELETE_PER_SKILL_DEPENDENCIES} ${again}`,
      detail: PER_SKILL_DEPENDENCY,
    },
    "deployment-receipt-refused": receiptNotice(
      receiptOf(error),
      folderOutcome,
      again,
    ),
    "retry-incomplete": {
      label: `${name} still incomplete`,
      message:
        operation.kind === "update"
          ? UPDATE_INCOMPLETE_SENTENCE
          : unfinishedOperationNotice(operation).message,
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
): NoticeWords {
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
  return copy["retry-failed"];
}
