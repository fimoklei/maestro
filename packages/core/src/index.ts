export type {
  CategoryChange,
  CategoryError,
  CategoryList,
  CategoryResult,
  CopyPreview,
  HarnessCategories,
  HarnessCategoriesResult,
} from "./categories/categories";
export {
  CATEGORIES_PREVIEW_KINDS,
  type CategoriesDifference,
  type CategoriesProposalCreated,
  type CategoriesProposalError,
  type CategoriesProposalPreview,
  type CategoriesProposalRow,
  type CategoryCount,
  type MovedItem,
} from "./categories/categories-proposal";
export {
  COPY_MODES,
  type CopyFacts,
  type CopyMode,
} from "./categories/copy-harness-categories";
export {
  composeUseCases,
  type UseCasePorts,
  type UseCases,
} from "./compose-use-cases";
export { ApmCliDriver } from "./deploy/apm-cli-driver";
export { SelectionWriter } from "./deploy/apply-selection";
export {
  type ApmDriverPort,
  type BulkDeployReport,
  type DeployedContentState,
  DeploySkill,
  type DeploySkillError,
  type DeploySkillResult,
  type DeployTarget,
  type HeldSkill,
  type LinkedDestination,
} from "./deploy/deploy-skill";
export { DEPLOY_TOOLS, type SupportedTool } from "./deploy/deploy-tools";
export { DeployedCleanupAdapter } from "./deploy/deployed-cleanup";
export { DeployedContentAdapter } from "./deploy/deployed-content";
export { DeployedLocation } from "./deploy/deployed-location";
export { DeployedRefAdapter } from "./deploy/deployed-ref";
export type { BlockingCopy } from "./deploy/held-copies";
export { InFlightLocks } from "./deploy/in-flight-locks";
export { InventoryGitAdapter } from "./deploy/inventory-git";
export { LocalCopyGuard } from "./deploy/local-copy-guard";
export { isValidSkillSlug } from "./deploy/package-ref";
export { RecordedPackageAdapter } from "./deploy/recorded-package";
export type {
  KeptUnverifiedCopy,
  RemoveCheck,
  RemoveToolCheck,
  RemoveWarning,
} from "./deploy/remove-check";
export {
  type BulkRemoveReport,
  type BulkRemoveTarget,
  RemoveDeployedSkill,
  type RemoveDeployedSkillError,
  type RemoveDeployedSkillResult,
  type RemovePreflightError,
  type RemovePreflightResult,
} from "./deploy/remove-deployed-skill";
export {
  type PendingOperation,
  RetryTargetOperation,
  type RetryTargetOperationError,
  type RetryTargetOperationResult,
} from "./deploy/retry-target-operation";
export { TargetOperationStore } from "./deploy/target-operation";
export {
  type CopyConsentRow,
  type UpdatePreview,
  type UpdatePreviewError,
  type UpdatePreviewResult,
  type UpdateRunError,
  type UpdateRunResult,
  type UpdateSkillRow,
  UpdateTarget,
} from "./deploy/update-target";
export type {
  ReportPlace,
  ReportSkill,
  ReportSkillState,
  WriteReport,
} from "./deploy/write-report";
export {
  type DeployStateExtras,
  DeployStateReader,
  type DeployStateResult,
  GlobalDeployStateReader,
  type GlobalDeployStateResult,
} from "./deploy-state/deploy-state-reader";
export type {
  DeployedPrimitive,
  PinnedPerSkill,
  ReleaseHead,
  SkippedEntry,
} from "./deploy-state/deploy-state-types";
export type {
  GlobalFolderState,
  GlobalTargetState,
  NotUpdatedCopies,
  NotUpdatedCopy,
  StrayCopy,
} from "./deploy-state/global-target";
export { ReleaseHeadReader } from "./deploy-state/release-head";
export { CheckVersionDrift } from "./drift/check-version-drift";
export type { VersionDrift } from "./drift/parse-outdated";
export {
  type DriftResult,
  ReadDrift,
  type ReadDriftEntry,
} from "./drift/read-drift";
export {
  CopySkillFolder,
  type CopySkillFolderResult,
} from "./filesystem/copy-skill-folder";
export { NodeCopyTreeFs } from "./filesystem/copy-tree-fs";
export {
  ChooseFolder,
  type ChooseFolderError,
} from "./folder-chooser/choose-folder";
export type {
  FolderChooserPort,
  HelperOutcome,
  RunHelper,
} from "./folder-chooser/folder-chooser-port";
export { MacosFolderChooser } from "./folder-chooser/macos-folder-chooser";
export { platformFolderChooser } from "./folder-chooser/platform-folder-chooser";
export { runHelper } from "./folder-chooser/run-helper";
export { WindowsFolderChooser } from "./folder-chooser/windows-folder-chooser";
export { readConfiguredGitOriginUrl } from "./git/configured-origin";
export {
  type GitHubPage,
  OWNER_REPO_PATTERN,
  readGitHubPage,
  UNKNOWN_PAGE,
} from "./git/github-page";
export {
  DeleteLocal,
  type DeleteLocalError,
  type DeleteLocalResult,
  type DeletionCheckResult,
  type PrimitiveDeletionCheck,
} from "./harness/delete-local";
export {
  DiscardChange,
  type DiscardChangeError,
  type DiscardChangeResult,
  type DiscardCheckResult,
  type DiscardEffect,
} from "./harness/discard-change";
export { GhCliAdapter } from "./harness/gh-cli-adapter";
export { HarnessFetchGate } from "./harness/harness-fetch-gate";
export { HarnessFreshnessStore } from "./harness/harness-freshness-store";
export { HarnessGitAdapter } from "./harness/harness-git";
export type { HarnessMovementKind } from "./harness/harness-movements";
export {
  HARNESS_PRIMITIVE_TYPES,
  type HarnessPrimitiveType,
  type PrimitiveRef,
} from "./harness/harness-primitive";
export type {
  HarnessReviewPort,
  HarnessReviewRead,
  NewReviewRequest,
  PullRequestRef,
  RequestedReviewer,
  ReviewRequest,
  ReviewWriteOutcome,
  ViewerRead,
} from "./harness/harness-review-port";
export {
  HARNESS_CHANGES,
  type HarnessChange,
  type HarnessStage,
  type HarnessStageRead,
  type HarnessStageRow,
  type ReviewRequestLink,
  type StageStatus,
} from "./harness/harness-stages";
export {
  ImportLocalEdits,
  type ImportLocalEditsCheckResult,
  type ImportLocalEditsInput,
  type ImportLocalEditsResult,
  type LocalEditsError,
  type LocalEditsRefusal,
  type LocalEditsSkill,
} from "./harness/import-local-edits";
export type { ImportMode } from "./harness/import-mode";
export {
  type EditPromptError,
  type EditPromptResult,
  ImportPrompt,
  type ImportPromptCheck,
  type ImportPromptsAnswer,
  type ImportPromptsError,
  type PromptEdit,
  type PromptImportDraft,
  type PromptImportOutcome,
  type PromptImportRefusal,
  type ReadPromptError,
} from "./harness/import-prompt";
export {
  type ImportCheck,
  type ImportNameBlocker,
  ImportSkill,
  type ImportSkillError,
  type ImportSourceBlocker,
} from "./harness/import-skill";
export type {
  ImportSkillsError,
  ImportSkillsInput,
  SkillFolder,
  SkillFolderOutcome,
  SkillFolderScan,
  SkillsFolderBlocker,
} from "./harness/import-skills";
export {
  Promote,
  type PromoteError,
  type PromoteResult,
} from "./harness/promote";
export {
  PromoteDeletion,
  type PromoteDeletionError,
  type PromoteDeletionResult,
} from "./harness/promote-deletion";
export {
  type ProposalActionError,
  type ProposalActionResult,
  ProposalActions,
  type WithdrawCheckResult,
  type WithdrawError,
} from "./harness/proposal-actions";
export type { ProposalSubject } from "./harness/proposal-subject";
export type {
  BatchItemError,
  BatchItemOutcome,
  BatchProposal,
  BatchReport,
  BatchRequest,
  ProposeBatch,
  ProposeBatchError,
  RunEnd,
  RunningProposeRun,
  RunProgress,
} from "./harness/propose-batch";
export type { SemverStep } from "./harness/propose-release-version";
export {
  PublishRelease,
  type PublishReleaseError,
  type PublishReleaseResult,
} from "./harness/publish-release";
export {
  type CloneSync,
  type HarnessFreshness,
  type HarnessRelease,
  type HarnessState,
  type HarnessStateError,
  type HarnessStateResult,
  ReadHarnessState,
  type ReleasePlan,
  type ReleasePlanError,
  type WorktreeAmbiguity,
} from "./harness/read-harness-state";
export type { PendingMovement } from "./harness/release-delta";
export type { ReleaseBlock } from "./harness/release-readiness";
export { RELEASE_TAG_PATTERN } from "./harness/release-tag";
export type {
  NameWithdrawalEffect,
  ReleaseWithdrawalEffect,
} from "./harness/release-withdrawal-effect";
export {
  type HarnessSkillTree,
  ReleasedContentReader,
} from "./harness/released-content";
export {
  type ReplaceEffect,
  WITHDRAW_EFFECTS,
  type WithdrawEffect,
} from "./harness/replace-effect";
export type {
  PullRequestsBefore,
  RestartReport,
} from "./harness/restart-report";
export {
  Restore,
  type RestoreError,
  type RestoreResult,
} from "./harness/restore";
export type { ManifestAdvisory } from "./harness/skill-manifest";
export type { StructuralProblem } from "./harness/validate-skill-structure";
export type { WaitingChange } from "./harness/waiting-changes";
export type {
  ItemWithdrawalEffect,
  ReleaseWithdrawal,
  WithdrawFromReleaseCheck,
  WithdrawFromReleaseError,
  WithdrawFromReleaseResult,
} from "./harness/withdraw-from-release";
export {
  resolveApmGlobalRoot,
  resolveApmScratchCwd,
  resolveMaestroConfigPath,
} from "./home-directory";
export { GitCloneAdapter } from "./inventory/clone-repository";
export {
  ConnectInventory,
  type ConnectInventoryError,
  type ConnectInventoryResult,
  type ConnectOutcome,
} from "./inventory/connect-inventory";
export { resolveDefaultBranch } from "./inventory/default-branch";
export { GitHarnessScaffoldAdapter } from "./inventory/harness-scaffold-git";
export { probeHead } from "./inventory/head-commit";
export {
  type InventoryPrimitive,
  type InventoryPrompt,
  InventoryReader,
  type InventoryResult,
  type InventorySkill,
} from "./inventory/inventory-reader";
export type { PendingRelease } from "./inventory/pending-release";
export type { ReleasedSkill } from "./inventory/released-primitives";
export { isRepositoryRoot } from "./inventory/repository-root";
export { resolveInventoryPath } from "./inventory/resolve-inventory-path";
export {
  ScaffoldHarness,
  type ScaffoldHarnessError,
} from "./inventory/scaffold-harness";
export { ScaffoldOffers } from "./inventory/scaffold-offers";
export { nodeUseCasePorts } from "./node-use-case-ports";
export { ConfigStore } from "./registry/config-store";
export type { FileSystemPort } from "./registry/file-system";
export { NodeFileSystem } from "./registry/node-file-system";
export {
  type RegisterError,
  Registry,
  type RegistryEntry,
  type RepoStatus,
} from "./registry/registry";
export type { RepoPathError } from "./registry/repo-path";
export {
  type SkillTree,
  skillTree,
} from "./skill-content/skill-content";
export { ToolPresenceAdapter } from "./tools/tool-presence";
