import type {
  CategoriesProposalError,
  CategoryError,
  ChooseFolderError,
  ConnectInventoryError,
  DeleteLocalError,
  DeploySkillError,
  DiscardChangeError,
  EditPromptError,
  HarnessStateError,
  ImportPromptsError,
  ImportSkillsError,
  LocalEditsError,
  PromoteDeletionError,
  PromoteError,
  ProposalActionError,
  ProposeBatchError,
  PublishReleaseError,
  ReadPromptError,
  ReleasePlanError,
  RemoveDeployedSkillError,
  RemovePreflightError,
  RepoPathError,
  RestoreError,
  RetryTargetOperationError,
  ScaffoldHarnessError,
  UpdatePreviewError,
  UpdateRunError,
  WithdrawError,
  WithdrawFromReleaseError,
  WorktreeAmbiguity,
} from "@maestro/core";
import type { PromptFieldProblem } from "@maestro/core/prompt-file";

type ErrorStatus = 400 | 403 | 404 | 409 | 422 | 500 | 502 | 503 | 504;

const TIMED_OUT = { status: 504 } as const;

export type ErrorTable<TCode extends string> = Record<
  TCode,
  { status: ErrorStatus }
>;

export const deployErrorResponses: ErrorTable<DeploySkillError> = {
  "unsupported-primitive-type": { status: 422 },
  "invalid-name": { status: 400 },
  "unknown-skill": { status: 404 },
  "inventory-not-configured": { status: 409 },
  "inventory-unreadable": { status: 503 },
  "repo-not-registered": { status: 403 },
  "inventory-origin-unavailable": { status: 502 },
  "no-published-tag": { status: 422 },
  "not-at-target-release": { status: 409 },
  "target-pinned-per-skill": { status: 409 },
  "manifest-not-recognised": { status: 409 },
  "manifest-legacy-entry": { status: 409 },
  "ref-unresolvable": { status: 409 },
  "operation-unfinished": { status: 409 },
  "deploy-incomplete": { status: 502 },
  "local-diverged-from-tag": { status: 409 },
  "target-behind-release": { status: 409 },
  "deployed-diverged-from-lock": { status: 409 },
  "deployed-unverifiable": { status: 409 },
  "deployed-unreadable": { status: 409 },
  "lockfile-malformed": { status: 409 },
  "deploy-in-progress": { status: 409 },
  "no-supported-tool": { status: 409 },
  "auth-required": { status: 502 },
  "destination-symlinked": { status: 409 },
  "hand-made-skill-folder": { status: 409 },
  "deployment-receipt-refused": { status: 409 },
  "tag-check-timed-out": TIMED_OUT,
  "deploy-timed-out": TIMED_OUT,
  "deploy-failed": { status: 502 },
  "deploy-not-started": { status: 502 },
};

export const retryOperationErrorResponses: ErrorTable<RetryTargetOperationError> =
  {
    "repo-not-registered": { status: 403 },
    "nothing-to-retry": { status: 409 },
    "retry-in-progress": { status: 409 },
    "deployed-diverged-from-lock": { status: 409 },
    "deployed-unverifiable": { status: 409 },
    "deployed-unreadable": { status: 409 },
    "lockfile-malformed": { status: 409 },
    "destination-symlinked": { status: 409 },
    "hand-made-skill-folder": { status: 409 },
    "manifest-not-recognised": { status: 409 },
    "manifest-legacy-entry": { status: 409 },
    "deployment-receipt-refused": { status: 409 },
    "retry-incomplete": { status: 502 },
    "retry-timed-out": TIMED_OUT,
    "retry-failed": { status: 502 },
  };

export const removeErrorResponses: ErrorTable<RemoveDeployedSkillError> = {
  "unsupported-primitive-type": { status: 422 },
  "invalid-name": { status: 400 },
  "repo-not-registered": { status: 403 },
  "no-supported-tool": { status: 409 },
  "not-deployed": { status: 404 },
  "lockfile-malformed": { status: 409 },
  "ref-unresolvable": { status: 409 },
  "deployed-unreadable": { status: 409 },
  "deployed-diverged-from-lock": { status: 409 },
  "deployed-diverged-pinned-per-skill": { status: 409 },
  "kept-diverged-from-lock": { status: 409 },
  "cost-not-acknowledged": { status: 409 },
  "remove-in-progress": { status: 409 },
  "manifest-not-recognised": { status: 409 },
  "manifest-legacy-entry": { status: 409 },
  "operation-unfinished": { status: 409 },
  "destination-symlinked": { status: 409 },
  "hand-made-skill-folder": { status: 409 },
  "deployment-receipt-refused": { status: 409 },
  "remove-incomplete": { status: 502 },
  "remove-timed-out": TIMED_OUT,
  "remove-timed-out-unrecorded": TIMED_OUT,
  "remove-failed": { status: 502 },
};

export const removePreflightErrorResponses: ErrorTable<RemovePreflightError> = {
  "unsupported-primitive-type":
    removeErrorResponses["unsupported-primitive-type"],
  "invalid-name": removeErrorResponses["invalid-name"],
  "repo-not-registered": removeErrorResponses["repo-not-registered"],
  "no-supported-tool": removeErrorResponses["no-supported-tool"],
  "deployed-diverged-from-lock":
    removeErrorResponses["deployed-diverged-from-lock"],
  "deployed-diverged-pinned-per-skill":
    removeErrorResponses["deployed-diverged-pinned-per-skill"],
  "kept-diverged-from-lock": removeErrorResponses["kept-diverged-from-lock"],
  "preflight-failed": { status: 502 },
};

export const updatePreviewErrorResponses: ErrorTable<UpdatePreviewError> = {
  "repo-not-registered": removeErrorResponses["repo-not-registered"],
  "no-supported-tool": removeErrorResponses["no-supported-tool"],
  "not-deployed": removeErrorResponses["not-deployed"],
  "lockfile-malformed": removeErrorResponses["lockfile-malformed"],
  "deployed-unreadable": deployErrorResponses["deployed-unreadable"],
  "inventory-not-configured": deployErrorResponses["inventory-not-configured"],
  "inventory-unreadable": deployErrorResponses["inventory-unreadable"],
  "no-published-tag": deployErrorResponses["no-published-tag"],
  "inventory-origin-unavailable":
    deployErrorResponses["inventory-origin-unavailable"],
  "ref-unresolvable": deployErrorResponses["ref-unresolvable"],
  "skill-not-in-release": { status: 422 },
  "destination-symlinked": deployErrorResponses["destination-symlinked"],
  "hand-made-skill-folder": deployErrorResponses["hand-made-skill-folder"],
  "preview-failed": { status: 502 },
};

export const updateRunErrorResponses: ErrorTable<UpdateRunError> = {
  ...updatePreviewErrorResponses,
  "status-out-of-date": { status: 409 },
  "update-in-progress": deployErrorResponses["deploy-in-progress"],
  "operation-unfinished": deployErrorResponses["operation-unfinished"],
  "deployed-diverged-from-lock":
    deployErrorResponses["deployed-diverged-from-lock"],
  "deployed-unverifiable": deployErrorResponses["deployed-unverifiable"],
  "manifest-not-recognised": deployErrorResponses["manifest-not-recognised"],
  "manifest-legacy-entry": deployErrorResponses["manifest-legacy-entry"],
  "deployment-receipt-refused":
    deployErrorResponses["deployment-receipt-refused"],
  "update-incomplete": { status: 502 },
  "update-timed-out": TIMED_OUT,
  "update-failed": { status: 502 },
};

export const refusalCodes = Object.keys(removePreflightErrorResponses) as [
  RemovePreflightError,
  ...RemovePreflightError[],
];

const HEADED_REPO_PATH_RESPONSES: ErrorTable<RepoPathError> = {
  missing: { status: 400 },
  relative: { status: 400 },
  "not-found": { status: 400 },
  "not-a-directory": { status: 400 },
};

export const connectErrorResponses: ErrorTable<ConnectInventoryError> = {
  ...HEADED_REPO_PATH_RESPONSES,
  "not-a-github-url": { status: 400 },
  "not-a-folder-path": { status: 400 },
  "url-carries-credentials": { status: 400 },
  "destination-occupied": { status: 409 },
  "clone-differs-from-github": { status: 409 },
  "clone-in-progress": { status: 409 },
  "clone-auth-failed": { status: 422 },
  "clone-unavailable": { status: 422 },
  "clone-failed": { status: 422 },
  "not-an-inventory": { status: 422 },
  scaffoldable: { status: 422 },
  "no-usable-origin": { status: 422 },
  "no-default-branch": { status: 422 },
};

export const scaffoldErrorResponses: ErrorTable<ScaffoldHarnessError> = {
  ...HEADED_REPO_PATH_RESPONSES,
  "not-a-repository": { status: 422 },
  "already-a-harness": { status: 409 },
  "path-occupied": { status: 409 },
  "no-default-branch": { status: 422 },
  "not-on-default-branch": { status: 409 },
  "not-offered": { status: 409 },
  busy: { status: 409 },
  "git-identity-missing": { status: 409 },
  "write-failed": { status: 422 },
  "commit-failed": { status: 422 },
  "push-rejected": { status: 422 },
  "push-offline": { status: 502 },
  "connect-failed": { status: 422 },
};

export const harnessErrorResponses: ErrorTable<HarnessStateError> = {
  "not-configured": { status: 409 },
  "no-usable-origin": { status: 422 },
};

export const releasePlanErrorResponses: ErrorTable<ReleasePlanError> = {
  ...harnessErrorResponses,
  "no-answer": { status: 409 },
};

export const publishReleaseErrorResponses: ErrorTable<PublishReleaseError> = {
  ...harnessErrorResponses,
  "no-answer": { status: 409 },
  "empty-delta": { status: 409 },
  "root-skill-file": { status: 409 },
  "already-released": { status: 409 },
  "plan-changed": { status: 409 },
  "publish-failed": { status: 502 },
  "publish-in-progress": { status: 409 },
};

export const promoteErrorResponses: ErrorTable<PromoteError> = {
  ...harnessErrorResponses,
  "invalid-skill": { status: 400 },
  "no-answer": { status: 409 },
  "skill-missing": { status: 422 },
  "destination-unsafe": { status: 409 },
  "push-elsewhere": { status: 422 },
  "source-changed": { status: 409 },
  "concurrent-change": { status: 409 },
  "extra-requests": { status: 409 },
  "proposed-by-other": { status: 409 },
  "git-identity-missing": { status: 409 },
  "commit-failed": { status: 422 },
  "promote-failed": { status: 502 },
  "promote-in-progress": { status: 409 },
};

export const proposeBatchErrorResponses: ErrorTable<ProposeBatchError> = {
  ...harnessErrorResponses,
  "no-answer": { status: 409 },
  "confirmation-stale": { status: 409 },
  "git-identity-missing": promoteErrorResponses["git-identity-missing"],
  "promote-in-progress": { status: 409 },
};

export const proposalErrorResponses: ErrorTable<ProposalActionError> = {
  ...harnessErrorResponses,
  "invalid-skill": { status: 400 },
  "no-answer": { status: 409 },
  "review-unavailable": { status: 409 },
  "review-unknown": { status: 409 },
  "request-gone": { status: 409 },
  "extra-requests": { status: 409 },
  "request-exists": { status: 409 },
  "proposed-by-other": { status: 409 },
  "action-failed": { status: 502 },
};

const worktreeAmbiguityResponses: ErrorTable<WorktreeAmbiguity> = {
  "sparse-checkout": { status: 409 },
  "merge-in-progress": { status: 409 },
  "rebase-in-progress": { status: 409 },
  "unresolved-conflicts": { status: 409 },
  unreadable: { status: 409 },
};

export const withdrawErrorResponses: ErrorTable<WithdrawError> = {
  ...proposalErrorResponses,
  ...worktreeAmbiguityResponses,
  "destination-unsafe": { status: 409 },
  "destination-unreadable": { status: 409 },
  "push-elsewhere": promoteErrorResponses["push-elsewhere"],
  "withdraw-in-progress": { status: 409 },
  "branch-by-other": { status: 409 },
  "commit-email-missing": { status: 409 },
  "branch-authors-unknown": { status: 409 },
  "confirmation-stale": { status: 409 },
  "replace-failed": { status: 500 },
  "close-failed": { status: 502 },
  "branch-delete-failed": { status: 502 },
};

export const deletionErrorResponses: ErrorTable<PromoteDeletionError> = {
  ...harnessErrorResponses,
  "invalid-skill": promoteErrorResponses["invalid-skill"],
  "no-answer": { status: 409 },
  "confirmation-stale": { status: 409 },
  "not-deleted": { status: 422 },
  ...worktreeAmbiguityResponses,
  "push-elsewhere": promoteErrorResponses["push-elsewhere"],
  "source-changed": { status: 409 },
  "extra-requests": promoteErrorResponses["extra-requests"],
  "proposed-by-other": promoteErrorResponses["proposed-by-other"],
  "git-identity-missing": promoteErrorResponses["git-identity-missing"],
  "commit-failed": promoteErrorResponses["commit-failed"],
  "promote-failed": { status: 502 },
  "promote-in-progress": promoteErrorResponses["promote-in-progress"],
};

export const localDeletionErrorResponses: ErrorTable<DeleteLocalError> = {
  "not-configured": { status: 409 },
  "invalid-skill": { status: 400 },
  "already-gone": { status: 409 },
  "no-answer": { status: 409 },
  "confirmation-stale": { status: 409 },
  "destination-unsafe": { status: 409 },
  "destination-unreadable": { status: 409 },
  "delete-failed": { status: 500 },
  "delete-in-progress": { status: 409 },
};

export const restoreErrorResponses: ErrorTable<RestoreError> = {
  "not-configured": { status: 409 },
  "invalid-skill": { status: 400 },
  "head-moved": { status: 409 },
  "staged-changes": { status: 409 },
  "not-in-commit": { status: 422 },
  "destination-exists": { status: 409 },
  "destination-unsafe": { status: 409 },
  "destination-unreadable": { status: 409 },
  "source-unreadable": { status: 409 },
  ...worktreeAmbiguityResponses,
  "restore-in-progress": { status: 409 },
  "restore-failed": { status: 500 },
};

export const discardErrorResponses: ErrorTable<DiscardChangeError> = {
  "not-configured": { status: 409 },
  "invalid-skill": { status: 400 },
  ...worktreeAmbiguityResponses,
  "no-answer": { status: 409 },
  "already-proposed": { status: 409 },
  "nothing-to-discard": { status: 409 },
  "confirmation-stale": { status: 409 },
  "destination-unsafe": { status: 409 },
  "destination-unreadable": { status: 409 },
  "discard-in-progress": { status: 409 },
  "discard-failed": { status: 500 },
};

export const releaseWithdrawalErrorResponses: ErrorTable<WithdrawFromReleaseError> =
  {
    "not-configured": { status: 409 },
    "invalid-skill": { status: 400 },
    ...worktreeAmbiguityResponses,
    "no-answer": { status: 409 },
    "not-pending-release": { status: 409 },
    "proposal-open": { status: 409 },
    "confirmation-stale": { status: 409 },
    "clone-not-current": { status: 409 },
    "push-refused": { status: 403 },
    offline: { status: 502 },
    "push-elsewhere": promoteErrorResponses["push-elsewhere"],
    "withdraw-in-progress": { status: 409 },
    "git-identity-missing": promoteErrorResponses["git-identity-missing"],
    "commit-failed": promoteErrorResponses["commit-failed"],
    "withdraw-failed": { status: 502 },
  };

type EditPromptRefusal = Exclude<
  EditPromptError,
  Exclude<PromptFieldProblem, "long-text">
>;

export const promptWriteErrorResponses: ErrorTable<
  Exclude<EditPromptRefusal, "prompt-missing" | "prompt-changed">
> = {
  "long-text": { status: 422 },
  "not-configured": { status: 409 },
  "destination-unsafe": { status: 409 },
  "destination-unreadable": { status: 409 },
  "import-in-progress": { status: 409 },
  "write-failed": { status: 500 },
};

export const importPromptsErrorResponses: ErrorTable<ImportPromptsError> = {
  "not-configured": promptWriteErrorResponses["not-configured"],
  "destination-unsafe": promptWriteErrorResponses["destination-unsafe"],
  "destination-unreadable": promptWriteErrorResponses["destination-unreadable"],
  "import-in-progress": promptWriteErrorResponses["import-in-progress"],
};

export const readPromptErrorResponses: ErrorTable<ReadPromptError> = {
  "not-configured": promptWriteErrorResponses["not-configured"],
  "invalid-name": { status: 400 },
  "prompt-missing": { status: 404 },
  "destination-unsafe": promptWriteErrorResponses["destination-unsafe"],
  "destination-unreadable": promptWriteErrorResponses["destination-unreadable"],
};

export const editPromptErrorResponses: ErrorTable<EditPromptRefusal> = {
  ...promptWriteErrorResponses,
  "prompt-missing": readPromptErrorResponses["prompt-missing"],
  "prompt-changed": { status: 409 },
};

export const isEditPromptRefusal = (
  code: EditPromptError,
): code is EditPromptRefusal => Object.hasOwn(editPromptErrorResponses, code);

export const importLocalEditsErrorResponses: ErrorTable<LocalEditsError> = {
  "not-configured": { status: 409 },
  "repo-not-registered": { status: 403 },
  "unfinished-operation": { status: 409 },
  "target-unreadable": { status: 422 },
  "import-in-progress": { status: 409 },
};

export const importSkillsErrorResponses: ErrorTable<ImportSkillsError> = {
  "not-configured": { status: 409 },
  "import-in-progress": { status: 409 },
};

export const chooseFolderErrorResponses: ErrorTable<ChooseFolderError> = {
  "chooser-unavailable": { status: 409 },
  "chooser-busy": { status: 409 },
  "chooser-failed": { status: 502 },
};

export const categoriesProposalErrorResponses: ErrorTable<CategoriesProposalError> =
  {
    "not-configured": { status: 409 },
    "categories-unreadable": { status: 500 },
    "no-usable-origin": { status: 422 },
    "no-answer": { status: 409 },
    "list-empty": { status: 409 },
    "list-too-large": { status: 409 },
    "list-unchanged": { status: 409 },
    "proposed-by-other": { status: 409 },
    "request-unchanged": { status: 409 },
    "proposal-changed": { status: 409 },
    "push-elsewhere": { status: 422 },
    "git-identity-missing": promoteErrorResponses["git-identity-missing"],
    "promote-failed": { status: 502 },
    "push-failed-after-delete": { status: 502 },
    "promote-in-progress": { status: 409 },
  };

export const categoryErrorResponses: ErrorTable<CategoryError> = {
  "name-invalid": { status: 400 },
  "name-exists": { status: 409 },
  "category-not-found": { status: 404 },
  "item-not-found": { status: 404 },
  "not-configured": { status: 409 },
  "categories-unreadable": { status: 500 },
  "harness-categories-unread": { status: 503 },
  "no-harness-categories": { status: 409 },
};
