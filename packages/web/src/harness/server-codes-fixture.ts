import type {
  DeleteLocalError,
  DiscardChangeError,
  HarnessStateError,
  LocalEditsRefusal,
  PromoteDeletionError,
  PromoteError,
  ProposalActionError,
  PublishReleaseError,
  ReleasePlanError,
  RestoreError,
  WithdrawError,
  WithdrawFromReleaseError,
} from "@maestro/core";
import { HttpError } from "../api/http";
import type { CopyExample } from "../copy-catalogue";
import type { NoticeContent } from "../ui/notice";

export const codes = <Code extends string>(all: Record<Code, true>) =>
  Object.keys(all) as Code[];

export const UNKNOWN_CODE = "a-code-this-build-predates";

export const refusal = (code: string) => new HttpError(422, "", code);

export const HARNESS_STATE_CODES = codes<HarnessStateError>({
  "not-configured": true,
  "no-usable-origin": true,
});

export const RELEASE_PLAN_CODES = codes<ReleasePlanError>({
  "not-configured": true,
  "no-usable-origin": true,
  "no-answer": true,
});

export const PUBLISH_RELEASE_CODES = codes<PublishReleaseError>({
  "not-configured": true,
  "no-usable-origin": true,
  "no-answer": true,
  "empty-delta": true,
  "root-skill-file": true,
  "already-released": true,
  "plan-changed": true,
  "publish-failed": true,
  "publish-in-progress": true,
});

export const PROMOTE_CODES = codes<PromoteError>({
  "not-configured": true,
  "no-usable-origin": true,
  "invalid-skill": true,
  "no-answer": true,
  "skill-missing": true,
  "destination-unsafe": true,
  "push-elsewhere": true,
  "source-changed": true,
  "concurrent-change": true,
  "extra-requests": true,
  "proposed-by-other": true,
  "git-identity-missing": true,
  "commit-failed": true,
  "promote-failed": true,
  "promote-in-progress": true,
});

export const PROMOTE_DELETION_CODES = codes<PromoteDeletionError>({
  "not-configured": true,
  "no-usable-origin": true,
  "invalid-skill": true,
  "no-answer": true,
  "confirmation-stale": true,
  "not-deleted": true,
  "sparse-checkout": true,
  "merge-in-progress": true,
  "rebase-in-progress": true,
  "unresolved-conflicts": true,
  unreadable: true,
  "push-elsewhere": true,
  "source-changed": true,
  "extra-requests": true,
  "proposed-by-other": true,
  "git-identity-missing": true,
  "commit-failed": true,
  "promote-failed": true,
  "promote-in-progress": true,
});

export const DELETE_LOCAL_CODES = codes<DeleteLocalError>({
  "not-configured": true,
  "invalid-skill": true,
  "already-gone": true,
  "no-answer": true,
  "confirmation-stale": true,
  "destination-unsafe": true,
  "destination-unreadable": true,
  "delete-failed": true,
  "delete-in-progress": true,
});

export const PROPOSAL_ACTION_CODES = codes<ProposalActionError>({
  "not-configured": true,
  "no-usable-origin": true,
  "invalid-skill": true,
  "no-answer": true,
  "review-unavailable": true,
  "review-unknown": true,
  "request-gone": true,
  "extra-requests": true,
  "request-exists": true,
  "proposed-by-other": true,
  "action-failed": true,
});

export const RESTORE_CODES = codes<RestoreError>({
  "not-configured": true,
  "invalid-skill": true,
  "head-moved": true,
  "staged-changes": true,
  "not-in-commit": true,
  "destination-exists": true,
  "destination-unsafe": true,
  "destination-unreadable": true,
  "source-unreadable": true,
  "sparse-checkout": true,
  "merge-in-progress": true,
  "rebase-in-progress": true,
  "unresolved-conflicts": true,
  unreadable: true,
  "restore-in-progress": true,
  "restore-failed": true,
});

export const WITHDRAW_CODES = codes<WithdrawError>({
  "not-configured": true,
  "no-usable-origin": true,
  "invalid-skill": true,
  "no-answer": true,
  "review-unavailable": true,
  "review-unknown": true,
  "request-gone": true,
  "extra-requests": true,
  "request-exists": true,
  "proposed-by-other": true,
  "action-failed": true,
  "push-elsewhere": true,
  "sparse-checkout": true,
  "merge-in-progress": true,
  "rebase-in-progress": true,
  "unresolved-conflicts": true,
  unreadable: true,
  "destination-unsafe": true,
  "destination-unreadable": true,
  "withdraw-in-progress": true,
  "replace-failed": true,
  "close-failed": true,
  "branch-delete-failed": true,
  "branch-by-other": true,
  "commit-email-missing": true,
  "branch-authors-unknown": true,
  "confirmation-stale": true,
});

export const DISCARD_CHANGE_CODES = codes<DiscardChangeError>({
  "not-configured": true,
  "invalid-skill": true,
  "sparse-checkout": true,
  "merge-in-progress": true,
  "rebase-in-progress": true,
  "unresolved-conflicts": true,
  unreadable: true,
  "no-answer": true,
  "already-proposed": true,
  "nothing-to-discard": true,
  "confirmation-stale": true,
  "destination-unsafe": true,
  "destination-unreadable": true,
  "discard-in-progress": true,
  "discard-failed": true,
});

export const WITHDRAW_FROM_RELEASE_CODES = codes<WithdrawFromReleaseError>({
  "not-configured": true,
  "invalid-skill": true,
  "sparse-checkout": true,
  "merge-in-progress": true,
  "rebase-in-progress": true,
  "unresolved-conflicts": true,
  unreadable: true,
  "no-answer": true,
  "not-pending-release": true,
  "proposal-open": true,
  "confirmation-stale": true,
  "clone-not-current": true,
  "push-refused": true,
  offline: true,
  "push-elsewhere": true,
  "withdraw-in-progress": true,
  "git-identity-missing": true,
  "commit-failed": true,
  "withdraw-failed": true,
});

export const LOCAL_EDITS_REFUSALS = codes<LocalEditsRefusal>({
  "not-configured": true,
  "destination-unsafe": true,
  "source-unreadable": true,
  "outside-root": true,
  "deployed-copy": true,
  "origin-unproven": true,
  "missing-manifest": true,
  "invalid-frontmatter": true,
  "empty-description": true,
  "replaces-own-change": true,
  "nothing-to-carry-back": true,
  "invalid-name": true,
  "name-taken": true,
  "not-found": true,
  "not-a-directory": true,
  "destination-exists": true,
  "unsafe-link": true,
  "hard-linked-file": true,
  "special-file": true,
  "too-many-files": true,
  "too-large": true,
  "source-changed": true,
  "copy-failed": true,
  "not-an-update": true,
  unverified: true,
  "copy-not-selected": true,
  "copy-not-offered": true,
  "no-local-edits": true,
  "undoes-newer-changes": true,
});

export const refusalExamples = (
  label: string,
  read: (error: unknown) => NoticeContent | null,
  surfaceCodes: readonly string[],
): CopyExample[] =>
  [...surfaceCodes, UNKNOWN_CODE].map((code) => [
    `${label} · ${code === UNKNOWN_CODE ? "no answer from the server" : code}`,
    read(refusal(code)) ?? "",
  ]);
