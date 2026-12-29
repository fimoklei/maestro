import type {
  DeployedPrimitive,
  PendingOperation,
  ReleaseHead,
  SkippedEntry,
} from "@maestro/core";
import type { UseQueryResult } from "@tanstack/react-query";
import type { TargetDriftIndicator } from "../drift/drift-view-model";
import { skippedNeedsAttention } from "./skipped-entry-text";

// Pending/unknown must stay distinct from confirmed-empty, or the drift roll-up
// reads "in sync" while a real behind entry is hidden.
export type DeployedView =
  | { status: "pending" }
  | { status: "unknown" }
  | {
      status: "ready";
      names: string[];
      skippedCount: number;
      attentionCount: number;
      // Update target removes a dropped skill from a target that follows one
      // release, so No longer released needs no hand there.
      followsRelease: boolean;
    };

export function globalToolView(
  names: string[],
  skipped: readonly SkippedEntry[],
  releaseHead: ReleaseHead | undefined,
): DeployedView {
  return {
    status: "ready",
    names,
    skippedCount: 0,
    attentionCount: skipped.filter(skippedNeedsAttention).length,
    followsRelease: releaseHead !== undefined,
  };
}

// The one place that upgrades a confirmed "empty" to "foreign", so the sidebar
// and the card never disagree (#655).
export function withOtherOrigins(
  indicator: TargetDriftIndicator,
  otherOrigins: string[],
): TargetDriftIndicator {
  return indicator === "empty" && otherOrigins.length > 0
    ? "foreign"
    : indicator;
}

export type DeployStateRead = Pick<
  UseQueryResult<{
    primitives: DeployedPrimitive[];
    skipped: SkippedEntry[];
    releaseHead?: ReleaseHead;
    pendingOperation?: PendingOperation;
  }>,
  "data" | "isError"
>;

export const currentHead = (read: {
  data?: { releaseHead?: ReleaseHead } | undefined;
  isError: boolean;
}): ReleaseHead | undefined =>
  read.isError ? undefined : read.data?.releaseHead;

export function toDeployedView(deployState: DeployStateRead): DeployedView {
  if (deployState.isError) {
    return { status: "unknown" };
  }
  if (deployState.data === undefined) {
    return { status: "pending" };
  }
  return {
    status: "ready",
    names: deployState.data.primitives.map((primitive) => primitive.name),
    skippedCount: deployState.data.skipped.length,
    attentionCount: deployState.data.skipped.filter(skippedNeedsAttention)
      .length,
    followsRelease: deployState.data.releaseHead !== undefined,
  };
}
