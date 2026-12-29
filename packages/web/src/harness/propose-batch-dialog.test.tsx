import type { BatchProposal, BatchReport, PrimitiveRef } from "@maestro/core";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { NoticeCopy } from "../ui/notice";
import { plainText } from "../ui/phrase";
import { ITEM_WORDS } from "./item-words";
import { promoteRefusals } from "./notice-copy";
import {
  CREATE_PULL_REQUEST_ON_GITHUB,
  noGhNotice,
  notInNextReleaseNotice,
  PULL_REQUEST_MISSING_REASON,
  restartedMissingReason,
  restartedReason,
} from "./propose-batch-copy";
import { ProposeBatchDialog } from "./propose-batch-dialog";
import type { ProposeRunEnd } from "./use-propose-run";

const REVIEW: PrimitiveRef = { type: "skill", name: "code-review" };
const TDD: PrimitiveRef = { type: "skill", name: "tdd" };
const LINT: PrimitiveRef = { type: "skill", name: "lint" };
const ITEMS = [REVIEW, TDD, LINT];

const compareUrl = (name: string) =>
  `https://github.com/acme/harness/compare/main...maestro/${name}?expand=1`;

const proposal = (
  ref: PrimitiveRef,
  pullRequest: BatchProposal["pullRequest"],
): BatchProposal => ({
  ...ref,
  branch: `maestro/${ref.name}`,
  compareUrl: compareUrl(ref.name),
  pullRequest,
});

const opened = (ref: PrimitiveRef) =>
  proposal(ref, {
    state: "opened",
    number: 12,
    url: "https://github.com/acme/harness/pull/12",
  });

const missing = (ref: PrimitiveRef, gh: "available" | "absent") =>
  proposal(ref, { state: "missing", gh });

const showReport = (end: ProposeRunEnd) => {
  render(
    <ProposeBatchDialog
      items={ITEMS.map((ref) => ({
        ...ref,
        change: "edit",
        seenRemoteTree: null,
      }))}
      origin="acme/harness"
      step={{ phase: "report", end }}
      onClose={() => {}}
    />,
  );
  return screen.getByRole("dialog");
};

const ran = (report: BatchReport) => showReport({ kind: "ran", report });

const rowsOf = (dialog: HTMLElement, group: string) =>
  within(within(dialog).getByRole("region", { name: group })).getAllByRole(
    "listitem",
  );

const textsOf = (rows: readonly HTMLElement[]) =>
  rows.map((row) => row.textContent);

const inlineWords = ({ label, message, detail }: NoticeCopy) =>
  `${label}${plainText(message)}${plainText(detail ?? "")}`;

const barWords = ({ wholeRun, message, ...copy }: NoticeCopy) =>
  inlineWords({
    ...copy,
    message: `${wholeRun === undefined ? "" : `${wholeRun} `}${plainText(message)}`,
  });

const reasonOf = (error: "push-elsewhere" | "source-changed") =>
  promoteRefusals(ITEM_WORDS.skill)[error];

const isAbove = (first: HTMLElement, second: HTMLElement) =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !==
  0;

describe("the Propose changes Report", () => {
  it("states a refusal under the item's name, and nothing about the whole run", () => {
    const dialog = ran({
      proposed: [opened(LINT)],
      failed: [
        { error: "push-elsewhere", items: [REVIEW] },
        { error: "source-changed", items: [TDD] },
      ],
      gh: "available",
    });

    expect(textsOf(rowsOf(dialog, "Not proposed · 2"))).toEqual([
      `code-reviewEdit✕${inlineWords(reasonOf("push-elsewhere"))}`,
      `tddEdit✕${inlineWords(reasonOf("source-changed"))}`,
    ]);
    expect(dialog).not.toHaveTextContent(/Nothing was pushed/);
    expect(within(dialog).queryByRole("alert")).toBeNull();
  });

  it("states one cause that stopped every item once, in a bar over the names", () => {
    const dialog = ran({
      proposed: [],
      failed: [{ error: "push-elsewhere", items: ITEMS }],
      gh: "available",
    });

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      /Nothing was pushed\./,
    );
    expect(within(dialog).getByRole("alert").textContent).toBe(
      `✕${barWords(reasonOf("push-elsewhere"))}`,
    );
    expect(textsOf(rowsOf(dialog, "Not proposed · 3"))).toEqual([
      "code-review",
      "tdd",
      "lint",
    ]);
  });

  it("states a missing gh once, above the rows, beside an item it doesn't cover", () => {
    const dialog = ran({
      proposed: [missing(REVIEW, "absent"), missing(TDD, "absent")],
      failed: [{ error: "source-changed", items: [LINT] }],
      gh: "absent",
    });

    const bar = within(dialog).getByRole("alert");
    expect(bar).toHaveTextContent(noGhNotice(2).label);
    expect(within(dialog).getAllByText(noGhNotice(2).label)).toHaveLength(1);
    const pushed = rowsOf(dialog, "Pull request missing · 2");
    const refused = rowsOf(dialog, "Not proposed · 1");
    for (const row of [...refused, ...pushed]) {
      expect(isAbove(bar, row)).toBe(true);
    }
    expect(textsOf(pushed)).toEqual([
      `code-reviewEdit${CREATE_PULL_REQUEST_ON_GITHUB}`,
      `tddEdit${CREATE_PULL_REQUEST_ON_GITHUB}`,
    ]);
    expect(textsOf(refused)).toEqual([
      `lintEdit✕${inlineWords(reasonOf("source-changed"))}`,
    ]);
  });

  it("keeps the reason of a missing pull request that gh didn't cause", () => {
    const dialog = ran({
      proposed: [missing(REVIEW, "available"), missing(TDD, "absent")],
      failed: [],
      gh: "absent",
    });

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      plainText(noGhNotice(1).message),
    );
    const [review, tdd] = rowsOf(dialog, "Pull request missing · 2");
    expect(review).toHaveTextContent(
      plainText(PULL_REQUEST_MISSING_REASON.message),
    );
    expect(tdd).not.toHaveTextContent(
      plainText(PULL_REQUEST_MISSING_REASON.message),
    );
  });

  it("keeps a row for each compare link, also when one reason covers every item", () => {
    const dialog = ran({
      proposed: ITEMS.map((ref) => missing(ref, "available")),
      failed: [],
      gh: "available",
    });

    expect(within(dialog).queryByRole("alert")).toBeNull();
    const rows = rowsOf(dialog, "Pull request missing · 3");
    expect(
      rows.map((row) => within(row).getByRole("link").getAttribute("href")),
    ).toEqual(ITEMS.map(({ name }) => compareUrl(name)));
    for (const row of rows) {
      expect(row).toHaveTextContent(PULL_REQUEST_MISSING_REASON.label);
    }
  });

  it("states what a restart left undone under the names it left", () => {
    const dialog = showReport({
      kind: "restarted",
      report: {
        outcome: "read",
        proposed: [],
        missing: [LINT],
        notProposed: [REVIEW, TDD],
      },
    });

    expect(textsOf(rowsOf(dialog, "Not proposed · 2"))).toEqual([
      `code-review, tdd✕${inlineWords(restartedReason(2))}`,
    ]);
    expect(textsOf(rowsOf(dialog, "Pull request missing · 1"))).toEqual([
      `lintEdit⚠${inlineWords(restartedMissingReason(1))}`,
    ]);
  });

  it("states a restart before every item in a bar", () => {
    const dialog = showReport({
      kind: "restarted",
      report: {
        outcome: "read",
        proposed: [],
        missing: [],
        notProposed: ITEMS,
      },
    });

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      restartedReason(3).label,
    );
    expect(textsOf(rowsOf(dialog, "Not proposed · 3"))).toEqual([
      "code-review",
      "tdd",
      "lint",
    ]);
  });
});

describe("the Propose changes confirmation", () => {
  it("keeps the bar that blocks it below the list", () => {
    render(
      <ProposeBatchDialog
        items={[{ ...REVIEW, change: "deletion", seenRemoteTree: null }]}
        origin="acme/harness"
        step={{ phase: "confirming", onConfirm: () => {} }}
        onClose={() => {}}
      />,
    );

    const bar = screen.getByText(notInNextReleaseNotice([]).label);
    expect(isAbove(screen.getByRole("listitem"), bar)).toBe(true);
  });
});
