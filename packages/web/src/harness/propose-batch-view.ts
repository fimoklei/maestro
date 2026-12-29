import type {
  BatchItemError,
  BatchItemOutcome,
  BatchProposal,
  BatchReport,
  BatchRequest,
  HarnessChange,
  PrimitiveRef,
  PromoteDeletionError,
  PromoteError,
  PullRequestRef,
} from "@maestro/core";
import { TYPE_WORD } from "../inventory/type-filter";
import type { Problem } from "../ui/notice";
import type { ReportGroup } from "../ui/report";
import { CHANGE_WORD } from "./change-words";
import { ITEM_WORDS } from "./item-words";
import { deletionRefusals, promoteRefusals } from "./notice-copy";
import {
  CREATE_PULL_REQUEST_ON_GITHUB,
  NOT_PROPOSED,
  PROPOSED,
  PROPOSED_NOTE,
  PULL_REQUEST_MISSING,
  PULL_REQUEST_MISSING_REASON,
  restartedMissingReason,
  restartedReason,
} from "./propose-batch-copy";
import type { ProposeRunEnd } from "./use-propose-run";

/**
 * An item as the reader ticked it: what it is, what it changes, and for a
 * deletion the default-branch tree its row showed (null where none).
 */
export type BatchItem = PrimitiveRef & {
  change: HarnessChange;
  seenRemoteTree: string | null;
};

const keyOf = ({ type, name }: PrimitiveRef) => `${type}:${name}`;

// The order the Change column reads in.
const CHANGES: HarnessChange[] = ["addition", "edit", "rename", "deletion"];

/** The request for a ticked item; a deletion carries the tree it was confirmed against. */
export const batchRequest = (item: BatchItem): BatchRequest =>
  item.change === "deletion"
    ? {
        type: item.type,
        name: item.name,
        change: item.change,
        // The confirmation blocks a deletion without a tree, so the empty
        // one never leaves; the server would refuse it as stale.
        seenRemoteTree: item.seenRemoteTree ?? "",
      }
    : { type: item.type, name: item.name, change: item.change };

export const batchItemOf = (request: BatchRequest): BatchItem => ({
  type: request.type,
  name: request.name,
  change: request.change,
  seenRemoteTree: request.change === "deletion" ? request.seenRemoteTree : null,
});

// Items under their Change word, in the Change column's order; empty
// groups are dropped.
function byChange<Row>(
  items: readonly BatchItem[],
  rowOf: (item: BatchItem) => Row,
) {
  return CHANGES.map((change) => {
    const rows = items.filter((item) => item.change === change);
    return {
      change,
      tone: "neutral" as const,
      legend: `${CHANGE_WORD[change]} · ${rows.length}`,
      rows: rows.map(rowOf),
    };
  }).filter((group) => group.rows.length > 0);
}

/** The confirmation's groups: Addition and Edit fold shut, Deletion stays open and last. */
export const confirmationGroups = (items: readonly BatchItem[]) =>
  byChange(items, (item) => ({
    key: keyOf(item),
    name: item.name,
    slots: [TYPE_WORD[item.type], null],
  })).map(({ change, ...group }) => ({
    ...group,
    folded: change !== "deletion",
  }));

/** Where one item stands while the batch runs. */
export type RunningState =
  | { state: "waiting" }
  | { state: "in-progress" }
  | { state: "failed" }
  | {
      state: "proposed";
      /** Null where the pull request is missing. */
      pullRequest: PullRequestRef | null;
    };

/**
 * The running batch: its items under their Change word, each with its type
 * and where it stands. Items run in order, so the first one with no outcome
 * is the one in progress.
 */
export function runningGroups(
  items: readonly BatchItem[],
  outcomes: readonly BatchItemOutcome[],
) {
  const landed = new Map(outcomes.map((outcome) => [keyOf(outcome), outcome]));
  const current = items.find((item) => !landed.has(keyOf(item)));
  const stateOf = (item: BatchItem): RunningState => {
    const outcome = landed.get(keyOf(item));
    if (outcome === undefined) {
      return { state: item === current ? "in-progress" : "waiting" };
    }
    if (!outcome.ok) return { state: "failed" };
    const { pullRequest } = outcome;
    return {
      state: "proposed",
      pullRequest:
        pullRequest.state === "missing"
          ? null
          : { number: pullRequest.number, url: pullRequest.url },
    };
  };
  return byChange(items, (item) => ({
    key: keyOf(item),
    name: item.name,
    type: TYPE_WORD[item.type],
    standing: stateOf(item),
  })).map(({ change: _change, ...group }) => group);
}

// A refusal reads in its own kind's words: a deletion's from the deletion
// table. Core returns only that kind's codes for an item, so each lookup holds.
const problemFor = (
  error: BatchItemError,
  ref: PrimitiveRef,
  item: BatchItem | undefined,
): Problem => {
  const words = ITEM_WORDS[ref.type];
  const { level: _level, ...copy } =
    item?.change === "deletion"
      ? // The server sends a deletion's codes for a deletion and a promotion's otherwise.
        deletionRefusals(words)[error as PromoteDeletionError]
      : promoteRefusals(words)[error as PromoteError];
  return { tone: "failed", ...copy };
};

const lacksGh = ({ pullRequest }: BatchProposal) =>
  pullRequest.state === "missing" && pullRequest.gh === "absent";

export const noGhCount = (report: BatchReport) =>
  report.proposed.filter(lacksGh).length;

/** The report: each failed item with its problem, then each proposed item. */
export function reportGroups(
  report: BatchReport,
  items: readonly BatchItem[],
): ReportGroup[] {
  const itemOf = (ref: PrimitiveRef) =>
    items.find((each) => keyOf(each) === keyOf(ref));
  const changeOf = (ref: PrimitiveRef) => {
    const item = itemOf(ref);
    return item === undefined ? undefined : CHANGE_WORD[item.change];
  };
  // A pushed branch whose pull request did not open is not proposed yet.
  const opened: { each: BatchProposal; request: PullRequestRef }[] = [];
  const missing: BatchProposal[] = [];
  for (const each of report.proposed) {
    const { pullRequest } = each;
    if (pullRequest.state === "missing") {
      missing.push(each);
    } else {
      opened.push({
        each,
        request: { number: pullRequest.number, url: pullRequest.url },
      });
    }
  }
  return [
    {
      tone: "failed",
      label: NOT_PROPOSED,
      landed: false,
      rows: report.failed.flatMap(({ error, items: failed }) =>
        failed.map((ref) => ({
          name: ref.name,
          change: changeOf(ref),
          problem: problemFor(error, ref, itemOf(ref)),
        })),
      ),
    },
    {
      tone: "attention",
      label: PULL_REQUEST_MISSING,
      landed: false,
      ...(opened.length === 0 ? { note: PROPOSED_NOTE } : {}),
      rows: missing.map((each) => ({
        name: each.name,
        change: changeOf(each),
        compare: { label: CREATE_PULL_REQUEST_ON_GITHUB, url: each.compareUrl },
        ...(lacksGh(each)
          ? {}
          : {
              problem: {
                tone: "attention" as const,
                ...PULL_REQUEST_MISSING_REASON,
              },
            }),
      })),
    },
    {
      tone: "good",
      label: PROPOSED,
      landed: true,
      rows: opened.map(({ each, request }) => ({
        name: each.name,
        change: changeOf(each),
        pullRequest: request,
      })),
    },
  ];
}

type RestartedReport = Extract<ProposeRunEnd, { kind: "restarted" }>["report"];

export function restartedReportGroups(
  report: RestartedReport,
  items: readonly BatchItem[],
): ReportGroup[] {
  const changeOf = (ref: PrimitiveRef) => {
    const item = items.find((each) => keyOf(each) === keyOf(ref));
    return item === undefined ? undefined : CHANGE_WORD[item.change];
  };
  return [
    {
      tone: "failed",
      label: NOT_PROPOSED,
      landed: false,
      rows: report.notProposed.map((ref) => ({
        name: ref.name,
        change: changeOf(ref),
        problem: {
          tone: "failed" as const,
          ...restartedReason(report.notProposed.length),
        },
      })),
    },
    {
      tone: "attention",
      label: PULL_REQUEST_MISSING,
      landed: false,
      ...(report.proposed.length === 0 ? { note: PROPOSED_NOTE } : {}),
      rows: report.missing.map((ref) => ({
        name: ref.name,
        change: changeOf(ref),
        problem: {
          tone: "attention" as const,
          ...restartedMissingReason(report.missing.length),
        },
      })),
    },
    {
      tone: "good",
      label: PROPOSED,
      landed: true,
      rows: report.proposed.map((each) => ({
        name: each.name,
        change: changeOf(each),
        pullRequest: each.pullRequest,
      })),
    },
  ];
}
