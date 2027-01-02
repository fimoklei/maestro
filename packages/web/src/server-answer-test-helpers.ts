import type {
  BulkDeployReport,
  BulkRemoveReport,
  CategoryList,
  CategoryResult,
  DeleteLocalResult,
  DeletionCheckResult,
  DeploySkillResult,
  DeployStateResult,
  DriftResult,
  EditPromptResult,
  GlobalDeployStateResult,
  HarnessState,
  HarnessStateError,
  ImportLocalEditsCheckResult,
  ImportLocalEditsResult,
  InventoryResult,
  PublishReleaseError,
  PublishReleaseResult,
  ReadPromptError,
  RegistryEntry,
  ReleasePlan,
  RemoveDeployedSkillResult,
  RemovePreflightResult,
  RetryTargetOperationResult,
  UpdatePreviewResult,
  UpdateRunResult,
} from "@maestro/core";
import type { PromptFieldProblem, PromptFile } from "@maestro/core/prompt-file";
import type { OkAnswer } from "./api/http";
import type {
  ErrorCode,
  Refusal,
  ResultAnswer,
  StubAnswer,
} from "./test-utils";

export type Held = { heldUntil?: Promise<void> };

type RefusalBody<Result> = Result extends { ok: false; error: string }
  ? Omit<Result, "ok">
  : never;

type DetailedAnswer<Result> = StubAnswer<OkAnswer<Result>, RefusalBody<Result>>;

type BodyRefusal = Refusal<"invalid-body"> & {
  message: string;
  detail: string;
};

type ReportMayBeDropped<Body extends { report: unknown }> = Omit<
  Body,
  "report"
> &
  Partial<Pick<Body, "report">>;

type WithoutBlockingCopies<Body> = Body extends unknown
  ? Omit<Body, "blockingCopies">
  : never;

type RepoGateRefusal = Refusal<"missing-repo" | "not-registered">;

export type RegistryAnswer = StubAnswer<{ repos: RegistryEntry[] }, never>;

export type InventoryAnswer = ResultAnswer<InventoryResult>;

export type GlobalDeployState = OkAnswer<GlobalDeployStateResult>;

export type GlobalDeployStateAnswer = ResultAnswer<GlobalDeployStateResult>;

export type RepoDeployState = OkAnswer<DeployStateResult>;

export type RepoDeployStateAnswer = StubAnswer<
  RepoDeployState,
  RefusalBody<DeployStateResult> | RepoGateRefusal
>;

export type DriftCheck =
  OkAnswer<DriftResult> | Extract<DriftResult, { ok: false }>;

export type DriftAnswer = StubAnswer<DriftCheck, RepoGateRefusal>;

export type DeployRefusal = WithoutBlockingCopies<
  RefusalBody<DeploySkillResult>
>;

export type DeployAnswer = StubAnswer<
  OkAnswer<DeploySkillResult>,
  DeployRefusal
>;

export type BulkDeployAnswer = StubAnswer<BulkDeployReport, BodyRefusal>;

export type BulkRemoveAnswer = StubAnswer<BulkRemoveReport, BodyRefusal>;

export type RemovalRefusal = RefusalBody<RemoveDeployedSkillResult>;

export type RemoveAnswer = StubAnswer<
  ReportMayBeDropped<OkAnswer<RemoveDeployedSkillResult>>,
  RemovalRefusal
>;

export type TargetCheck = OkAnswer<RemovePreflightResult>;

export type TargetCheckRefusal = RefusalBody<RemovePreflightResult>;

export type RemoveCheckAnswer = StubAnswer<TargetCheck, TargetCheckRefusal>;

export type UpdatePreviewAnswer = DetailedAnswer<UpdatePreviewResult>;

export type UpdateRefusal = RefusalBody<UpdateRunResult>;

export type UpdateAnswer = DetailedAnswer<UpdateRunResult>;

export type RetryRefusal = RefusalBody<RetryTargetOperationResult>;

export type RetryAnswer = DetailedAnswer<RetryTargetOperationResult>;

export type ImportCheckAnswer = ResultAnswer<ImportLocalEditsCheckResult>;

export type ImportAnswer = ResultAnswer<ImportLocalEditsResult>;

export type HarnessAnswer = StubAnswer<
  HarnessState,
  Refusal<HarnessStateError>
>;

export type PublishAnswer = StubAnswer<
  OkAnswer<PublishReleaseResult>,
  Refusal<PublishReleaseError> & { plan?: ReleasePlan }
>;

export type DeletionChecks = Extract<
  DeletionCheckResult,
  { ok: true }
>["checks"];

export type DeletionCheckAnswer = StubAnswer<
  DeletionChecks,
  Refusal<ErrorCode<DeletionCheckResult>>
>;

export type DeleteLocalAnswer = ResultAnswer<DeleteLocalResult>;

export type PromptReadAnswer = StubAnswer<PromptFile, Refusal<ReadPromptError>>;

type PromptFieldRefusal = Exclude<PromptFieldProblem, "long-text">;

export type PromptEditAnswer = StubAnswer<
  OkAnswer<EditPromptResult>,
  | Refusal<Exclude<ErrorCode<EditPromptResult>, PromptFieldRefusal>>
  | BodyRefusal
>;

export type CategoryAssignAnswer = StubAnswer<
  CategoryList,
  RefusalBody<CategoryResult>
>;
