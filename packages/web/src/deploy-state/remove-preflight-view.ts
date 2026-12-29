// A check that could not run is never reported as nothing-to-lose. A refusal
// (removal cannot happen) and a failure (cost unknown) mean opposites (#385).
import type {
  KeptUnverifiedCopy,
  RemoveCheck,
  RemovePreflightError,
  RemoveToolCheck,
  RemoveWarning,
} from "@maestro/core";
import { HttpError } from "../api/http";
import type { DeployStateNotice } from "./notice-copy";
import { removeNotice } from "./removal-notice-copy";
import type { SkillMark } from "./skill-mark";
import type { RemovePreflight } from "./use-remove-preflight";

// "checking" is not among them: an unfinished check has claimed nothing (#414).
export type RemoveRowWarning =
  | "none"
  // Nothing recorded to verify against. An edited copy never reaches a row:
  // the server refuses it (#775).
  | "cannot-verify"
  | "check-failed";

export type RemoveCheckState =
  // No per-row answer yet: still running, or the request failed.
  | { kind: "unanswered"; warning: "checking" | "check-failed" }
  | { kind: "repo"; warning: RemoveRowWarning }
  // A Global folder the answer left out was never checked, which is not a clean copy.
  | { kind: "per-folder"; folders: readonly RemoveFolderAnswer[] };

/** One Global folder the removal deletes from, with what the check found there. */
type RemoveFolderAnswer = Omit<RemoveToolCheck, "warning"> & {
  warning: RemoveRowWarning;
};

export type RemovePreflightView =
  | {
      kind: "offered";
      check: RemoveCheckState;
      keptUnverified?: readonly KeptUnverifiedCopy[];
    }
  // The code rides along so a bulk run can name which refusal took the target out (#423).
  | { kind: "refused"; code: RefusalCode; notice: DeployStateNotice };

type RefusalCode = RemovePreflightError | "invalid-body";

// Keyed by core's error union, so a new refusal there is a type error here.
// An unrecognised code falls through to the failure state.
const REFUSES_THE_REMOVAL: Record<RefusalCode, boolean> = {
  "invalid-body": true,
  "unsupported-primitive-type": true,
  "invalid-name": true,
  "repo-not-registered": true,
  "no-supported-tool": true,
  "deployed-diverged-from-lock": true,
  "deployed-diverged-pinned-per-skill": true,
  "kept-diverged-from-lock": true,
  "preflight-failed": false,
};

function refusal(
  error: unknown,
  mark: SkillMark | null,
): { code: RefusalCode; notice: DeployStateNotice } | null {
  if (!(error instanceof HttpError) || error.code === undefined) {
    return null;
  }
  // An unknown code reads undefined in REFUSES_THE_REMOVAL below.
  const code = error.code as RefusalCode;
  return REFUSES_THE_REMOVAL[code] === true
    ? { code, notice: removeNotice(error, mark) }
    : null;
}

// "invalid-body" never travels: it says the request was malformed, not that
// the target refused.
export function refusedPreflightCode(
  view: RemovePreflightView,
): RemovePreflightError | null {
  if (view.kind !== "refused" || view.code === "invalid-body") {
    return null;
  }
  return view.code;
}

const unanswered = (
  warning: "checking" | "check-failed",
): RemovePreflightView => ({
  kind: "offered",
  check: { kind: "unanswered", warning },
});

export function removePreflightView(
  query: {
    data: RemovePreflight | undefined;
    error: unknown;
    // Not isPending or isFetching: isPending goes false for good once any answer
    // is cached, and isFetching misses a fetch paused offline (#381).
    fetchStatus: "fetching" | "paused" | "idle";
    isError: boolean;
  },
  mark: SkillMark | null,
): RemovePreflightView {
  // Ahead of both the failure and the data: either still holds the previous
  // check's answer, which would price an unchecked removal (#381).
  if (query.fetchStatus !== "idle") {
    return unanswered("checking");
  }
  // Error before data: a failed refetch leaves a now-disproved answer in hand.
  if (query.isError) {
    const refused = refusal(query.error, mark);
    return refused === null
      ? unanswered("check-failed")
      : { kind: "refused", ...refused };
  }
  if (query.data === undefined) {
    return unanswered("checking");
  }
  const kept = query.data.check.keptUnverified ?? [];
  return {
    kind: "offered",
    check: checkState(query.data.check),
    ...(kept.length === 0 ? {} : { keptUnverified: kept }),
  };
}

function checkState(check: RemoveCheck): RemoveCheckState {
  return check.scope === "repo"
    ? { kind: "repo", warning: rowWarningFor(check.warning) }
    : {
        kind: "per-folder",
        folders: check.tools.map((entry) => ({
          ...entry,
          warning: rowWarningFor(entry.warning),
        })),
      };
}

function rowWarningFor(warning: RemoveWarning | null): RemoveRowWarning {
  switch (warning) {
    case "cannot-verify-local-edits":
      return "cannot-verify";
    case "check-did-not-run":
      return "check-failed";
    case null:
      return "none";
  }
}
