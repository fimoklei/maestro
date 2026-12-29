import type {
  RemoveDeployedSkillError,
  RemovePreflightError,
} from "@maestro/core";
import { HttpError } from "../api/http";
import { REMOVE_SKILL, rereadLabel } from "../ui/control-labels";
import type { NoticeCopy } from "../ui/notice";
import { phrase } from "../ui/phrase";
import { REGISTER_STEP } from "./deploy-state-copy";
import {
  handMadeFallback,
  handMadeNotice,
  handMadeOf,
  WRITE_REFUSAL_STEPS,
} from "./hand-made-notice-copy";
import { linkedNotice, linkedOf, unnamedLink } from "./linked-notice-copy";
import {
  type Body,
  DELETE_PER_SKILL_DEPENDENCIES,
  type DeployStateNotice,
  MANIFEST_OTHER_SHAPE,
  noticeFor,
  PER_SKILL_DEPENDENCY,
  STOPPED_AFTER,
  UNKNOWN_DETAIL,
} from "./notice-copy";
import { REASON } from "./reason-copy";
import { RETRY_REMOVAL } from "./release-head-copy";
import {
  isLocalEditsCode,
  type LocalEditsCode,
  removalReading,
} from "./removal-reading";
import { unwrittenFoldersStep } from "./remove-edits-notice-copy";
import type { RemoveTargetState } from "./remove-ledger-rows";
import type { SkillMark } from "./skill-mark";

const [NOTHING_REMOVED, REMOVE_AGAIN] = WRITE_REFUSAL_STEPS.remove;

const READ_LIST_AGAIN = `Select ${rereadLabel("Deploy-state")} on the Deploy-state screen to read the list again.`;

const RETRY_ON_DEPLOY_STATE = `On the Deploy-state screen, select ${RETRY_REMOVAL}.`;

const TIMED_OUT = `The removal ${STOPPED_AFTER} ${RETRY_ON_DEPLOY_STATE}`;

const TIMED_OUT_UNRECORDED = `The removal ${STOPPED_AFTER} Select ${REMOVE_SKILL} to start it again.`;

const FILES_REMAIN = "apm reported success, but some files remain.";

const FILES_MAY_REMAIN =
  "Some of the skill's files may still be in the target.";

export type RemoveCode = RemoveDeployedSkillError | RemovePreflightError;

const NOT_REMOVED: Record<LocalEditsCode, string> = {
  "deployed-diverged-from-lock": "The skill wasn't removed.",
  "deployed-diverged-pinned-per-skill": "The skill wasn't removed.",
  "kept-diverged-from-lock": NOTHING_REMOVED,
};

const REMOVE: Record<Exclude<RemoveCode, LocalEditsCode>, Body> = {
  "unsupported-primitive-type": {
    wholeRun: NOTHING_REMOVED,
    message: "Maestro removes skills only. Select a skill, then remove again.",
  },
  "invalid-name": {
    wholeRun: NOTHING_REMOVED,
    message: "A skill name uses lowercase letters, digits and single hyphens.",
  },
  "repo-not-registered": {
    message: `${REGISTER_STEP}, then remove again.`,
  },
  "no-supported-tool": {
    message:
      "Neither Claude Code nor Codex is on this machine. There is nothing here to remove.",
  },
  "not-deployed": {
    wholeRun: NOTHING_REMOVED,
    message: READ_LIST_AGAIN,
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
    wholeRun: NOTHING_REMOVED,
    message: `A copy changed after the check. Read the list again, then select ${REMOVE_SKILL}.`,
  },
  "remove-in-progress": {
    message:
      "A removal is still running on this target. Wait for it to finish.",
  },
  "manifest-not-recognised": {
    wholeRun: NOTHING_REMOVED,
    message:
      "Leave one dependency on the Harness with a skills list in apm.yml, then remove the skill again.",
    detail: MANIFEST_OTHER_SHAPE,
  },
  "manifest-legacy-entry": {
    wholeRun: NOTHING_REMOVED,
    message: `${DELETE_PER_SKILL_DEPENDENCIES} then remove the skill again.`,
    detail: PER_SKILL_DEPENDENCY,
  },
  "operation-unfinished": {
    message:
      "An earlier change on this target didn't finish. Open the target on the Deploy-state screen and finish that change, then remove the skill again.",
  },
  "destination-symlinked": {
    wholeRun: NOTHING_REMOVED,
    message: unnamedLink(REMOVE_AGAIN),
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
    message: TIMED_OUT,
    detail: FILES_MAY_REMAIN,
  },
  "remove-timed-out-unrecorded": {
    message: TIMED_OUT_UNRECORDED,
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

const UNKNOWN_REMOVE: DeployStateNotice = {
  label: "Removal outcome unknown",
  message:
    "Nothing confirmed the removal. Check the target on the Deploy-state screen to see whether the skill is still deployed.",
  detail: UNKNOWN_DETAIL,
};

const isRemoveCode = (code: string): code is RemoveCode =>
  isLocalEditsCode(code) || Object.hasOwn(REMOVE, code);

function noticeForCode(
  code: RemoveCode,
  mark: SkillMark | null,
): DeployStateNotice {
  if (isLocalEditsCode(code)) {
    const { word, step } = removalReading(code, mark);
    return { label: word, wholeRun: NOT_REMOVED[code], message: step };
  }
  return { label: REASON[code], ...REMOVE[code] };
}

export function removeNotice(
  error: unknown,
  mark: SkillMark | null,
): DeployStateNotice {
  const code = error instanceof HttpError ? (error.code ?? "") : "";
  if (isLocalEditsCode(code)) {
    const elsewhere = unwrittenFoldersStep(error);
    if (elsewhere !== null) {
      return { label: removalReading(code, mark).word, message: elsewhere };
    }
  }
  const linked = linkedOf(error);
  if (code === "destination-symlinked" && linked !== undefined) {
    return linkedNotice(linked, NOTHING_REMOVED, REMOVE_AGAIN);
  }
  if (code === "hand-made-skill-folder") {
    return handMadeNotice(
      "remove",
      handMadeOf(error),
      [],
      NOTHING_REMOVED,
      REMOVE_AGAIN,
    );
  }
  return isRemoveCode(code)
    ? noticeForCode(code, mark)
    : noticeFor(REMOVE, error, UNKNOWN_REMOVE);
}

const FOUND: Record<Exclude<RemoveTargetState, "unknown">, string> = {
  removed: "The skill is gone.",
  "not-removed": "The skill is still there.",
};

type ProvenBody = Pick<NoticeCopy, "message" | "detail">;

const PROVEN: Record<
  Exclude<RemoveTargetState, "unknown">,
  Partial<Record<RemoveCode, ProvenBody>>
> = {
  removed: {
    "remove-failed": { message: READ_LIST_AGAIN },
    "remove-incomplete": { message: RETRY_ON_DEPLOY_STATE },
    "remove-timed-out": { message: TIMED_OUT },
    "remove-timed-out-unrecorded": { message: TIMED_OUT_UNRECORDED },
  },
  "not-removed": {
    "remove-incomplete": {
      message: RETRY_ON_DEPLOY_STATE,
      detail: FILES_REMAIN,
    },
    "remove-failed": {
      message: `Select ${REMOVE_SKILL} on the Deploy-state screen to start the removal again.`,
    },
    "remove-timed-out": { message: TIMED_OUT },
    "remove-timed-out-unrecorded": { message: TIMED_OUT_UNRECORDED },
  },
};

export function removalNoticeFor(
  code: RemoveCode,
  mark: SkillMark | null,
  found: RemoveTargetState,
): DeployStateNotice {
  if (!isRemoveCode(code)) {
    return { ...UNKNOWN_REMOVE, label: code };
  }
  const notice = noticeForCode(code, mark);
  if (found === "unknown") return notice;
  const proven = PROVEN[found][code];
  const stated =
    proven === undefined ? notice : { label: notice.label, ...proven };
  return code === "remove-incomplete" && found === "not-removed"
    ? stated
    : {
        ...stated,
        detail:
          stated.detail === undefined
            ? FOUND[found]
            : phrase`${stated.detail} ${FOUND[found]}`,
      };
}
