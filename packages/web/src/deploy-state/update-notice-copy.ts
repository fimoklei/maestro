import type { UpdatePreviewError, UpdateRunError } from "@maestro/core";
import { HttpError } from "../api/http";
import { CHANGE_LOCATION_STEP } from "../settings/settings-copy";
import { DEPLOY_SKILL, rereadLabel, UPDATE_TARGET } from "../ui/control-labels";
import { answering } from "../ui/notice";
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
import { linkedNotice, linkedOf, unnamedLink } from "./linked-notice-copy";
import {
  type Body,
  COPIES_PREDATE_TRACKING,
  CREATE_RELEASE_STEP,
  DELETE_PER_SKILL_DEPENDENCIES,
  DEPLOY_AGAIN,
  type DeployStateNotice,
  noticeFor,
  PER_SKILL_DEPENDENCY,
  RETRY_ON_DEPLOY_STATE,
  STOPPED_AFTER,
} from "./notice-copy";
import { REASON } from "./reason-copy";
import type { UpdateCause } from "./update-outcome-report";
import {
  RETRY_UPDATE,
  UPDATE_AGAIN,
  UPDATE_INCOMPLETE_SENTENCE,
} from "./update-target-copy";

const [NOTHING_CHANGED] = WRITE_REFUSAL_STEPS.update;

const UNKNOWN_UPDATE: DeployStateNotice = {
  label: "Preview outcome unknown",
  wholeRun: NOTHING_CHANGED,
  message: `Wait a moment, ${UPDATE_AGAIN}`,
};

const UNKNOWN_UPDATE_RUN: DeployStateNotice = {
  label: "Update outcome unknown",
  message: `Nothing confirmed the update. Check the target on the Deploy-state screen, ${UPDATE_AGAIN}`,
};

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
  },
  "deployed-unreadable": {
    wholeRun: NOTHING_CHANGED,
    message: `Make the deployed copy readable, ${UPDATE_AGAIN}`,
  },
  "inventory-not-configured": {
    message: `${CHANGE_LOCATION_STEP}, ${UPDATE_AGAIN}`,
  },
  "inventory-unreadable": {
    message: `Select ${rereadLabel("Inventory")} on the Harness location screen, ${UPDATE_AGAIN}`,
  },
  "no-published-tag": {
    message: `${CREATE_RELEASE_STEP}, ${UPDATE_AGAIN}`,
  },
  "inventory-origin-unavailable": {
    message: `Point your clone's origin at its GitHub repository, ${UPDATE_AGAIN}`,
  },
  "ref-unresolvable": {
    wholeRun: NOTHING_CHANGED,
    message: `Leave one entry for the Harness in apm.lock.yaml, ${UPDATE_AGAIN}`,
    detail: "The target's record names more than one, or names no release.",
  },
  "skill-not-in-release": {
    wholeRun: NOTHING_CHANGED,
    message: `The latest release doesn't contain this skill. ${CREATE_RELEASE_STEP}, ${DEPLOY_AGAIN}`,
    detail: "The target keeps its own release.",
  },
  "destination-symlinked": {
    wholeRun: NOTHING_CHANGED,
    message: unnamedLink(UPDATE_AGAIN),
  },
  "hand-made-skill-folder": handMadeFallback(
    "update",
    ...WRITE_REFUSAL_STEPS.update,
  ),
  "preview-failed": {
    wholeRun: NOTHING_CHANGED,
    message: `Wait a moment, ${UPDATE_AGAIN}`,
  },
};

const UPDATE: Record<UpdateRunError, Body> = {
  ...UPDATE_PREVIEW,
  "status-out-of-date": {
    wholeRun: NOTHING_CHANGED,
    message: `The target changed after the preview. Select ${UPDATE_TARGET} again.`,
  },
  "update-in-progress": {
    message:
      "An update is still running on this target. Wait for it to finish.",
  },
  "operation-unfinished": {
    message: `An earlier change on this target didn't finish. Open the target on the Deploy-state screen and finish that change, then select ${UPDATE_TARGET} again.`,
  },
  "deployed-diverged-from-lock": {
    wholeRun: NOTHING_CHANGED,
    message: `Select ${UPDATE_TARGET} again to review the local edits before updating.`,
  },
  "deployed-unverifiable": {
    wholeRun: NOTHING_CHANGED,
    message: `Select ${UPDATE_TARGET} again to review the unverified copies before updating.`,
    detail: COPIES_PREDATE_TRACKING,
  },
  "manifest-not-recognised": {
    wholeRun: NOTHING_CHANGED,
    message: `Leave one dependency on the Harness with a skills list in apm.yml, ${UPDATE_AGAIN}`,
  },
  "manifest-legacy-entry": {
    wholeRun: NOTHING_CHANGED,
    message: `${DELETE_PER_SKILL_DEPENDENCIES} ${UPDATE_AGAIN}`,
    detail: PER_SKILL_DEPENDENCY,
  },
  "deployment-receipt-refused": receiptFallback(
    undefined,
    RETRY_ON_DEPLOY_STATE.update,
  ),
  "update-incomplete": {
    message: UPDATE_INCOMPLETE_SENTENCE,
  },
  "update-timed-out": {
    message: `The update ${STOPPED_AFTER} Select ${RETRY_UPDATE} to run it again.`,
    detail: "Some skills may still be on the earlier release.",
  },
  "update-failed": {
    message: `Nothing proved the update finished. Check the target on the Deploy-state screen, ${UPDATE_AGAIN}`,
  },
};

function folderNotice(
  error: unknown,
  outcome: string | undefined,
  again: string,
): DeployStateNotice | null {
  const code = error instanceof HttpError ? error.code : undefined;
  if (code === "destination-symlinked") {
    const linked = linkedOf(error);
    return linked === undefined
      ? { label: REASON[code], wholeRun: outcome, message: unnamedLink(again) }
      : linkedNotice(linked, outcome, again);
  }
  return code === "hand-made-skill-folder"
    ? handMadeNotice("update", handMadeOf(error), [], outcome, again)
    : null;
}

const withFolders = (
  notice: DeployStateNotice,
  error: unknown,
): DeployStateNotice =>
  folderNotice(error, ...WRITE_REFUSAL_STEPS.update) ?? notice;

const hasCode = (error: unknown, code: UpdateRunError): boolean =>
  error instanceof HttpError && error.code === code;

const receiptRefused = (error: unknown): boolean =>
  hasCode(error, "deployment-receipt-refused");

export const knownUpdateCause = (error: unknown): DeployStateNotice | null => {
  const again = `then select ${RETRY_UPDATE}.`;
  return receiptRefused(error)
    ? receiptNotice(receiptOf(error), undefined, again)
    : folderNotice(error, undefined, again);
};

const UNPROVEN: Body = {
  message: `Nothing proved the update finished. Select ${RETRY_UPDATE} to run it again.`,
};

const BESIDE_REPORT: Partial<Record<UpdateRunError, Body>> = {
  "update-incomplete": {
    message: `Select ${RETRY_UPDATE} to run the same release again.`,
  },
};

export function updateCause(error: unknown): UpdateCause | null {
  if (error === null) {
    return null;
  }
  return (
    answering(
      hasCode(error, "update-timed-out")
        ? updateNotice(error)
        : knownUpdateCause(error),
      error,
    ) ?? {
      fallback: answering(
        noticeFor(BESIDE_REPORT, error, {
          label: REASON["update-failed"],
          ...UNPROVEN,
        }),
        error,
      ),
    }
  );
}

export function updatePreviewNotice(error: unknown): DeployStateNotice {
  return withFolders(noticeFor(UPDATE_PREVIEW, error, UNKNOWN_UPDATE), error);
}

export function updateNotice(error: unknown): DeployStateNotice {
  return receiptRefused(error)
    ? receiptNotice(receiptOf(error), undefined, RETRY_ON_DEPLOY_STATE.update)
    : withFolders(noticeFor(UPDATE, error, UNKNOWN_UPDATE_RUN), error);
}

export function globalUpdateNotice(error: unknown): {
  notice: DeployStateNotice;
  unknown: boolean;
} {
  const notice = updateNotice(error);
  return notice.label === UNKNOWN_UPDATE_RUN.label
    ? { notice: UNKNOWN_GLOBAL_UPDATE_RUN, unknown: true }
    : { notice, unknown: false };
}
