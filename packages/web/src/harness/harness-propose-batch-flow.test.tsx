import type {
  BatchItemOutcome,
  BatchProposal,
  BatchReport,
  BatchRequest,
  HarnessState,
  PrimitiveRef,
  RestartReport,
  RunProgress,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectTooltipCause, sentence } from "../test-utils";
import {
  BATCH_RUN_ID,
  HARNESS_NOW,
  installHarnessHooks,
  NONE_BEFORE,
  RELEASED,
  renderHarness,
  row,
  stubHarnessServer,
  withStages,
} from "./harness-flow-fixture";
import { pullRequest } from "./stage-row-fixture";

installHarnessHooks();

// The default-branch tree the deleted skill's row was read against.
const OLD_DEPLOY_TREE = "9f2c1b7a3d4e5f60718293a4b5c6d7e8f9012345";

const PENDING = withStages(RELEASED, {
  proposal: [
    row("pending-proposal", "code-review", "not-yet-proposed", {
      change: "addition",
    }),
    row("pending-proposal", "release-notes", "not-yet-proposed", {
      type: "prompt",
      path: ".maestro/prompts/release-notes.md",
      change: "addition",
    }),
    row("pending-proposal", "tdd", "new-local-work", {
      requests: [pullRequest(12)],
    }),
    row("pending-proposal", "old-deploy", "not-yet-proposed", {
      change: "deletion",
      remoteTree: OLD_DEPLOY_TREE,
    }),
  ],
});

const CODE_REVIEW: PrimitiveRef = { type: "skill", name: "code-review" };
const RELEASE_NOTES: PrimitiveRef = { type: "prompt", name: "release-notes" };
const TDD: PrimitiveRef = { type: "skill", name: "tdd" };
const OLD_DEPLOY: PrimitiveRef = { type: "skill", name: "old-deploy" };

const REQUESTS: Record<string, BatchRequest> = {
  "code-review": { ...CODE_REVIEW, change: "addition" },
  "release-notes": { ...RELEASE_NOTES, change: "addition" },
  tdd: { ...TDD, change: "edit" },
  "old-deploy": {
    ...OLD_DEPLOY,
    change: "deletion",
    seenRemoteTree: OLD_DEPLOY_TREE,
  },
};

const requestOf = (ref: PrimitiveRef): BatchRequest => {
  const request = REQUESTS[ref.name];
  if (request === undefined) throw new Error(`no request for ${ref.name}`);
  return request;
};

const THREE = [CODE_REVIEW, RELEASE_NOTES, TDD].map(requestOf);

const proposal = (ref: PrimitiveRef, number: number): BatchProposal => ({
  ...ref,
  branch: `maestro/${ref.type === "prompt" ? "prompt." : ""}${ref.name}`,
  compareUrl: `https://github.com/acme/harness/compare/main...maestro/${ref.name}?expand=1`,
  pullRequest: {
    state: "opened",
    number,
    url: `https://github.com/acme/harness/pull/${number}`,
  },
});

const outcomesOf = (report: BatchReport): BatchItemOutcome[] => [
  ...report.proposed.map((each) => ({ ok: true as const, ...each })),
  ...report.failed.flatMap(({ error, items }) =>
    items.map((ref) => ({ ...ref, ok: false as const, error })),
  ),
];

const finished = (
  sent: Omit<BatchReport, "gh"> & Partial<Pick<BatchReport, "gh">>,
) => {
  const report: BatchReport = { gh: "available", ...sent };
  return {
    progress: [
      {
        body: {
          items: outcomesOf(report).map(requestOf),
          outcomes: outcomesOf(report),
          running: null,
          before: NONE_BEFORE,
          end: { outcome: "reported", report },
        } satisfies RunProgress,
      },
    ],
  };
};

const runningAfter = (
  outcomes: BatchItemOutcome[],
  running: PrimitiveRef,
): { body: RunProgress } => ({
  body: { items: THREE, outcomes, running, before: NONE_BEFORE, end: null },
});

const landed = (ref: PrimitiveRef, number: number): BatchItemOutcome => ({
  ok: true,
  ...proposal(ref, number),
});

const statusRegion = () =>
  document.querySelector('.sr-only[role="status"]')?.textContent;

const PROGRESS_READ = `GET /api/harness/promote/batch/${BATCH_RUN_ID}`;

const stepTimers = () =>
  vi.useFakeTimers({
    now: HARNESS_NOW,
    toFake: [
      "Date",
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
    ],
    shouldAdvanceTime: true,
  });

const box = (name: string, noun: "skill" | "prompt" = "skill") =>
  screen.getByRole("checkbox", { name: `Select ${name} ${noun}` });

const proposeChanges = () =>
  within(screen.getByRole("group", { name: /selected$/ })).getByRole("button", {
    name: "Propose changes",
  });

const ELEVEN_NAMES = [
  "code-review",
  "tdd",
  "lint-rules",
  "release-notes",
  "deploy",
  "debugging",
  "refactor",
  "security-review",
  "api-design",
  "docs",
  "triage",
] as const;

const ELEVEN_PROPOSALS = ELEVEN_NAMES.map((name) =>
  row("pending-proposal", name, "not-yet-proposed", { change: "addition" }),
);

const FETCHED: HarnessState = {
  ...RELEASED,
  freshness: { outcome: "fetched", lastFetchedAt: HARNESS_NOW.toISOString() },
};

const ELEVEN = withStages(FETCHED, { proposal: ELEVEN_PROPOSALS });

const reviewRow = (name: string, number: number) =>
  row("pending-review", name, "waiting-for-review", {
    change: "addition",
    requests: [pullRequest(number, name)],
  });

const firstOfEleven: PrimitiveRef = { type: "skill", name: ELEVEN_NAMES[0] };

const skillNamed = (name: string): PrimitiveRef => ({ type: "skill", name });

const opened = (name: string, number: number) => ({
  ...skillNamed(name),
  pullRequest: {
    number,
    url: `https://github.com/acme/harness/pull/${number}`,
  },
});

const restarted = (
  report: Omit<
    Extract<RestartReport, { outcome: "read" }>,
    "outcome" | "missing"
  >,
): RestartReport => ({ outcome: "read", missing: [], ...report });

const NO_SUCH_RUN = { status: 404, body: { error: "no-such-run" } };

async function proposeEleven() {
  await userEvent.click(
    await screen.findByRole("checkbox", {
      name: "Select all under Pending proposal",
    }),
  );
  await userEvent.click(proposeChanges());
}

async function tickThree() {
  await screen.findByRole("checkbox", { name: "Select code-review skill" });
  await userEvent.click(box("code-review"));
  await userEvent.click(box("release-notes", "prompt"));
  await userEvent.click(box("tdd"));
}

describe("proposing several changes from the selection bar", () => {
  it("sends every ticked addition and edit in one request and reports each pull request", async () => {
    const batches: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: PENDING },
      batch: finished({
        proposed: [
          proposal(CODE_REVIEW, 101),
          proposal(RELEASE_NOTES, 102),
          proposal(TDD, 12),
        ],
        failed: [],
      }),
      batches,
    });
    renderHarness();
    await tickThree();

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    expect(
      await within(dialog).findByRole("heading", {
        name: "Proposed 3 of 3 changes",
      }),
    ).toBeInTheDocument();
    expect(batches).toHaveLength(1);
    expect(batches[0]?.items).toEqual(expect.arrayContaining(THREE));
    expect(batches[0]?.items).toHaveLength(3);
    const proposed = within(dialog).getByRole("region", {
      name: "Proposed · 3",
    });
    for (const number of [101, 102, 12]) {
      expect(
        within(proposed).getByRole("link", {
          name: `Pull request #${number}, opens in a new tab`,
        }),
      ).toBeInTheDocument();
    }
    expect(within(proposed).getAllByText("Added")).toHaveLength(2);
    expect(within(proposed).getByText("Changed")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Review and merge each pull request on GitHub. Then select Create a release.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps the Report after the re-read moves every proposed row out of Pending proposal", async () => {
    stubHarnessServer({
      read: {
        body: PENDING,
        afterPromote: withStages(RELEASED, {
          proposal:
            PENDING.stages.proposal.outcome === "read"
              ? PENDING.stages.proposal.rows.filter(
                  (each) => each.name === "old-deploy",
                )
              : [],
          review: [
            reviewRow("code-review", 101),
            reviewRow("release-notes", 102),
            reviewRow("tdd", 12),
          ],
        }),
      },
      batch: finished({
        proposed: [
          proposal(CODE_REVIEW, 101),
          proposal(RELEASE_NOTES, 102),
          proposal(TDD, 12),
        ],
        failed: [],
      }),
    });
    renderHarness();
    await tickThree();

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    await within(dialog).findByRole("heading", {
      name: "Proposed 3 of 3 changes",
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("group", { name: /selected$/, hidden: true }),
      ).toBeNull(),
    );

    expect(screen.getByRole("dialog", { name: "Propose 3 changes" })).toBe(
      dialog,
    );
    expect(
      within(dialog).getByRole("heading", { name: "Proposed 3 of 3 changes" }),
    ).toBeInTheDocument();
  });

  it("keeps the dialog open while the batch runs, then clears the selection once closed", async () => {
    let release: () => void = () => {};
    const heldUntil = new Promise<void>((resolve) => {
      release = resolve;
    });
    stubHarnessServer({
      read: { body: PENDING },
      batch: {
        heldUntil,
        ...finished({
          proposed: [proposal(CODE_REVIEW, 101), proposal(TDD, 12)],
          failed: [],
        }),
      },
    });
    renderHarness();
    await screen.findByRole("checkbox", { name: "Select code-review skill" });
    await userEvent.click(box("code-review"));
    await userEvent.click(box("tdd"));

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 2 changes",
    });
    expect(
      within(dialog).getByRole("button", { name: "Proposing…" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("group", { name: "Added · 1" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("group", { name: "Changed · 1" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Close" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBe(dialog);

    release();
    await within(dialog).findByRole("heading", {
      name: "Proposed 2 of 2 changes",
    });
    const footer = within(dialog).getAllByRole("button", { name: "Close" });
    await userEvent.click(footer[footer.length - 1] as HTMLElement);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByRole("group", { name: /selected$/ })).toBeNull();
  });

  it("fills each row in as its item lands, announcing only the start and the end", async () => {
    stepTimers();
    const calls = stubHarnessServer({
      read: { body: PENDING },
      batch: {
        progress: [
          runningAfter([], CODE_REVIEW),
          runningAfter([landed(CODE_REVIEW, 101)], RELEASE_NOTES),
          runningAfter(
            [
              landed(CODE_REVIEW, 101),
              { ...RELEASE_NOTES, ok: false, error: "promote-failed" },
            ],
            TDD,
          ),
          ...finished({
            proposed: [proposal(CODE_REVIEW, 101), proposal(TDD, 12)],
            failed: [{ error: "promote-failed", items: [RELEASE_NOTES] }],
          }).progress,
        ],
      },
    });
    renderHarness();
    await tickThree();

    await userEvent.click(proposeChanges());
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    expect(
      within(dialog).getByRole("button", { name: "Proposing…" }),
    ).toBeInTheDocument();
    const spinning = (name: string) =>
      within(dialog)
        .getByText(name)
        .closest("li")
        ?.querySelector("[data-spinner]") ?? null;
    await waitFor(() => expect(spinning("code-review")).not.toBeNull());
    expect(statusRegion()).toBe("Proposing…");

    await vi.advanceTimersByTimeAsync(1000);
    expect(
      await within(dialog).findByRole("link", {
        name: "Pull request #101, opens in a new tab",
      }),
    ).toBeInTheDocument();
    expect(spinning("release-notes")).not.toBeNull();
    expect(spinning("code-review")).toBeNull();
    expect(
      within(dialog).queryByRole("link", {
        name: "Pull request #12, opens in a new tab",
      }),
    ).toBeNull();
    expect(
      within(dialog).queryByRole("heading", { name: /^Proposed \d/ }),
    ).toBeNull();
    for (const region of document.querySelectorAll(
      '[role="status"], [aria-live]',
    )) {
      expect(region.textContent).not.toContain("#101");
    }

    await vi.advanceTimersByTimeAsync(1000);
    await waitFor(() => expect(spinning("tdd")).not.toBeNull());
    expect(spinning("release-notes")).toBeNull();
    expect(
      within(dialog).queryByRole("heading", { name: /^Proposed \d/ }),
    ).toBeNull();

    await vi.advanceTimersByTimeAsync(1000);
    expect(
      await within(dialog).findByRole("heading", {
        name: "Proposed 2 of 3 changes",
      }),
    ).toBeInTheDocument();
    await waitFor(() => expect(statusRegion()).toBe(""));
    const reads = calls.filter((call) => call === PROGRESS_READ).length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls.filter((call) => call === PROGRESS_READ)).toHaveLength(reads);
  });

  it("collapses identical failures into one line with the items it covers", async () => {
    stubHarnessServer({
      read: { body: PENDING },
      batch: finished({
        proposed: [proposal(TDD, 12)],
        failed: [
          { error: "promote-failed", items: [CODE_REVIEW, RELEASE_NOTES] },
        ],
      }),
    });
    renderHarness();
    await tickThree();

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    await within(dialog).findByRole("heading", {
      name: "Proposed 1 of 3 changes",
    });
    const failed = within(dialog).getByRole("region", {
      name: "Not proposed · 2",
    });
    expect(within(failed).getAllByRole("listitem")).toHaveLength(1);
    expect(
      within(failed).getByText("code-review, release-notes"),
    ).toBeInTheDocument();
    expect(within(failed).getByText("Change not proposed")).toBeInTheDocument();
  });

  it("lists a pushed branch without a pull request apart, with its compare page", async () => {
    const pushedOnly = (ref: PrimitiveRef) => ({
      ...proposal(ref, 0),
      pullRequest: { state: "missing" as const, gh: "available" as const },
    });
    stubHarnessServer({
      read: { body: PENDING },
      batch: finished({
        proposed: [
          pushedOnly(CODE_REVIEW),
          pushedOnly(RELEASE_NOTES),
          proposal(TDD, 12),
        ],
        failed: [],
      }),
    });
    renderHarness();
    await tickThree();

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    await within(dialog).findByRole("heading", {
      name: "Proposed 1 of 3 changes",
    });
    const missing = within(dialog).getByRole("region", {
      name: "Pull request missing · 2",
    });
    const links = within(missing).getAllByRole("link", {
      name: "Create pull request on GitHub",
    });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://github.com/acme/harness/compare/main...maestro/code-review?expand=1",
      "https://github.com/acme/harness/compare/main...maestro/release-notes?expand=1",
    ]);
    // gh answered: each row keeps its own next step, and no lead states it.
    expect(
      within(missing).getAllByText(
        "The proposal branch is on GitHub without a pull request. Create one on GitHub, or create it from its row on the Harness screen.",
      ),
    ).toHaveLength(2);
    expect(within(dialog).queryByText(/not opened$/)).toBeNull();
    expect(
      within(dialog).getByRole("region", { name: "Proposed · 1" }),
    ).toBeInTheDocument();
  });

  it("says pushed, not proposed, when no pull request opened", async () => {
    const pushedOnly = (ref: PrimitiveRef) => ({
      ...proposal(ref, 0),
      pullRequest: { state: "missing" as const, gh: "available" as const },
    });
    stubHarnessServer({
      read: { body: PENDING },
      batch: finished({
        proposed: [
          pushedOnly(CODE_REVIEW),
          pushedOnly(RELEASE_NOTES),
          pushedOnly(TDD),
        ],
        failed: [],
      }),
    });
    renderHarness();
    await tickThree();

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    expect(
      await within(dialog).findByRole("heading", {
        name: "Pushed 3 of 3 changes",
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getAllByRole("link", {
        name: "Create pull request on GitHub",
      }),
    ).toHaveLength(3);
  });

  it("states once that gh is missing, and keeps the closing step, when no gh opened any pull request", async () => {
    const pushedOnly = (ref: PrimitiveRef) => ({
      ...proposal(ref, 0),
      pullRequest: { state: "missing" as const, gh: "absent" as const },
    });
    stubHarnessServer({
      read: { body: PENDING },
      batch: finished({
        proposed: [
          pushedOnly(CODE_REVIEW),
          pushedOnly(RELEASE_NOTES),
          pushedOnly(TDD),
        ],
        failed: [],
        gh: "absent",
      }),
    });
    renderHarness();
    await tickThree();

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    await within(dialog).findByRole("heading", {
      name: "Pushed 3 of 3 changes",
    });
    expect(within(dialog).getByText("Pull requests not opened")).toBeVisible();
    expect(
      within(dialog).getByText(
        "Select Create pull request on GitHub on each row.",
      ),
    ).toBeVisible();
    expect(
      within(dialog).getByText(
        "Maestro opens pull requests through gh, and gh isn't available.",
      ),
    ).toBeVisible();
    const missing = within(dialog).getByRole("region", {
      name: "Pull request missing · 3",
    });
    expect(
      within(missing).queryByText(/The proposal branch is on GitHub/),
    ).toBeNull();
    expect(
      within(missing).getByText(
        "Review and merge each pull request on GitHub. Then select Create a release.",
      ),
    ).toBeVisible();
  });

  it("states a failed progress read in a notice, keeps reading for 30 s, then stops, and lets the dialog close", async () => {
    stepTimers();
    const calls = stubHarnessServer({
      read: { body: PENDING },
      batch: {
        progress: [runningAfter([landed(CODE_REVIEW, 101)], TDD), "fails"],
      },
    });
    renderHarness();
    await tickThree();
    await userEvent.click(proposeChanges());
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });

    await vi.advanceTimersByTimeAsync(1000);

    expect(
      await within(dialog).findByText(
        "Couldn't read the progress of these changes",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Some changes may already be proposed. Select Close, then select Re-read Harness.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("The Maestro server didn't respond."),
    ).toBeInTheDocument();
    const readsAtNotice = calls.filter((call) => call === PROGRESS_READ).length;
    await vi.advanceTimersByTimeAsync(30_000);
    const readsAfterGrace = calls.filter(
      (call) => call === PROGRESS_READ,
    ).length;
    expect(readsAfterGrace).toBeGreaterThan(readsAtNotice);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls.filter((call) => call === PROGRESS_READ)).toHaveLength(
      readsAfterGrace,
    );
    const footer = within(dialog).getAllByRole("button", { name: "Close" });
    await userEvent.click(footer[footer.length - 1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("states a progress read that never answers once its timeout passes", async () => {
    stepTimers();
    stubHarnessServer({
      read: { body: PENDING },
      batch: { progress: ["hangs"] },
    });
    renderHarness();
    await tickThree();
    await userEvent.click(proposeChanges());
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    expect(
      within(dialog).getByRole("button", { name: "Proposing…" }),
    ).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(5000);

    expect(
      await within(dialog).findByText(
        "Couldn't read the progress of these changes",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Proposing…" }),
    ).toBeNull();
  });

  it("replaces the failed-read notice with the restart Report once Maestro answers again", async () => {
    stepTimers();
    const calls = stubHarnessServer({
      read: { body: ELEVEN },
      batch: {
        progress: [
          runningAfter([], firstOfEleven),
          "fails",
          "fails",
          NO_SUCH_RUN,
        ],
        restartReport: {
          body: restarted({
            proposed: [
              opened(ELEVEN_NAMES[0], 26),
              opened(ELEVEN_NAMES[1], 27),
            ],
            notProposed: ELEVEN_NAMES.slice(2).map(skillNamed),
          }),
        },
      },
    });
    renderHarness();
    await proposeEleven();
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 11 changes",
    });

    await vi.advanceTimersByTimeAsync(1000);
    expect(
      await within(dialog).findByText(
        "Couldn't read the progress of these changes",
      ),
    ).toBeInTheDocument();
    const harnessReads = () =>
      calls.filter((call) => call === "GET /api/harness").length;
    const harnessReadsAtNotice = harnessReads();

    await vi.advanceTimersByTimeAsync(10_000);

    expect(
      await within(dialog).findByRole("heading", {
        name: "Proposed 2 of 11 changes",
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText("Couldn't read the progress of these changes"),
    ).toBeNull();
    await waitFor(() =>
      expect(harnessReads()).toBeGreaterThan(harnessReadsAtNotice),
    );
  });

  it("asks the server for the Report when Maestro restarted mid-batch, and stops reading", async () => {
    stepTimers();
    const restartReports: Record<string, unknown>[] = [];
    const calls = stubHarnessServer({
      read: { body: ELEVEN },
      batch: {
        progress: [runningAfter([], firstOfEleven), NO_SUCH_RUN],
        restartReport: {
          body: restarted({
            proposed: [
              opened(ELEVEN_NAMES[0], 26),
              opened(ELEVEN_NAMES[1], 27),
            ],
            notProposed: ELEVEN_NAMES.slice(2).map(skillNamed),
          }),
        },
      },
      restartReports,
    });
    renderHarness();
    await proposeEleven();
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 11 changes",
    });

    await vi.advanceTimersByTimeAsync(1000);

    expect(
      await within(dialog).findByRole("heading", {
        name: "Proposed 2 of 11 changes",
      }),
    ).toBeInTheDocument();
    expect(restartReports).toEqual([
      { items: ELEVEN_NAMES.map(skillNamed), before: NONE_BEFORE },
    ]);
    const proposed = within(dialog).getByRole("region", {
      name: "Proposed · 2",
    });
    for (const number of [26, 27]) {
      expect(
        within(proposed).getByRole("link", {
          name: `Pull request #${number}, opens in a new tab`,
        }),
      ).toBeInTheDocument();
    }
    const failed = within(dialog).getByRole("region", {
      name: "Not proposed · 9",
    });
    expect(within(failed).getAllByRole("listitem")).toHaveLength(9);
    expect(
      within(failed).getByText(
        "Maestro restarted before these changes were proposed. Select them again under Pending proposal.",
      ),
    ).toBeVisible();
    expect(within(failed).queryByText("Change not proposed")).toBeNull();
    const reads = calls.filter((call) => call === PROGRESS_READ).length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls.filter((call) => call === PROGRESS_READ)).toHaveLength(reads);
  });

  it("keeps the restart Report after the re-read moves every proposed row out of Pending proposal", async () => {
    stepTimers();
    stubHarnessServer({
      read: {
        body: ELEVEN,
        afterPromote: withStages(FETCHED, {
          review: ELEVEN_NAMES.map((name, index) =>
            reviewRow(name, 26 + index),
          ),
        }),
      },
      batch: {
        progress: [NO_SUCH_RUN],
        restartReport: {
          body: restarted({
            proposed: ELEVEN_NAMES.map((name, index) =>
              opened(name, 26 + index),
            ),
            notProposed: [],
          }),
        },
      },
    });
    renderHarness();
    await proposeEleven();
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 11 changes",
    });

    await within(dialog).findByRole("heading", {
      name: "Proposed 11 of 11 changes",
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("group", { name: /selected$/, hidden: true }),
      ).toBeNull(),
    );

    expect(screen.getByRole("dialog", { name: "Propose 11 changes" })).toBe(
      dialog,
    );
    expect(
      within(dialog).getByRole("heading", {
        name: "Proposed 11 of 11 changes",
      }),
    ).toBeInTheDocument();
  });

  it("sends a branch a restart left without a pull request to Create pull request", async () => {
    stepTimers();
    stubHarnessServer({
      read: { body: ELEVEN },
      batch: {
        progress: [NO_SUCH_RUN],
        restartReport: {
          body: {
            outcome: "read",
            proposed: [],
            missing: [skillNamed(ELEVEN_NAMES[0])],
            notProposed: ELEVEN_NAMES.slice(1).map(skillNamed),
          },
        },
      },
    });
    renderHarness();
    await proposeEleven();
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 11 changes",
    });

    const missing = await within(dialog).findByRole("region", {
      name: "Pull request missing · 1",
    });
    expect(
      within(missing).getByText(
        "The proposal branch is on GitHub without a pull request. On the Harness screen, select Create pull request in the menu.",
      ),
    ).toBeVisible();
    expect(
      within(dialog).getByRole("heading", { name: "Pushed 1 of 11 changes" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("region", { name: "Not proposed · 10" }),
    ).toBeInTheDocument();
  });

  it("shows no Report when GitHub could not be read after the restart, and lets the dialog close", async () => {
    stepTimers();
    stubHarnessServer({
      read: { body: ELEVEN },
      batch: {
        progress: [NO_SUCH_RUN],
        restartReport: { body: { outcome: "github-unread" } },
      },
    });
    renderHarness();
    await proposeEleven();
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 11 changes",
    });

    expect(
      await within(dialog).findByText("Couldn't read GitHub"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Select Close, then select Re-read Harness."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Maestro restarted and couldn't read GitHub."),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("heading", { name: /^Proposed \d/ }),
    ).toBeNull();
    const footer = within(dialog).getAllByRole("button", { name: "Close" });
    await userEvent.click(footer[footer.length - 1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("states a run that stopped on an error as no report, not as a restart", async () => {
    stepTimers();
    const restartReports: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: PENDING },
      batch: {
        progress: [
          {
            body: {
              items: THREE,
              outcomes: [landed(CODE_REVIEW, 101)],
              running: null,
              before: NONE_BEFORE,
              end: { outcome: "failed" },
            },
          },
        ],
      },
      restartReports,
    });
    renderHarness();
    await tickThree();
    await userEvent.click(proposeChanges());
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });

    expect(
      await within(dialog).findByText("No report from Maestro"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Some changes may already be proposed. Select Close, then select Re-read Harness to see each one.",
      ),
    ).toBeInTheDocument();
    expect(restartReports).toEqual([]);
    expect(
      within(dialog).queryByRole("heading", { name: /^Proposed \d/ }),
    ).toBeNull();
  });

  it("states a refusal of the whole batch in the dialog", async () => {
    stubHarnessServer({
      read: { body: PENDING },
      batch: { body: { error: "promote-in-progress" }, status: 409 },
    });
    renderHarness();
    await tickThree();

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    expect(await within(dialog).findByText("Harness busy")).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("heading", { name: /^Proposed/ }),
    ).toBeNull();
  });

  it("asks first when the selection holds a deletion, with Deleted last and the others folded", async () => {
    const batches: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: PENDING },
      batch: finished({
        proposed: [proposal(CODE_REVIEW, 101), proposal(TDD, 12)],
        failed: [],
      }),
      batches,
    });
    renderHarness();
    await tickThree();
    await userEvent.click(box("old-deploy"));

    await userEvent.click(proposeChanges());

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 4 changes",
    });
    // The origin is set apart in its own element, so the paragraph is matched whole.
    expect(
      within(dialog).getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent ===
            "1 change deletes a skill from acme/harness when merged.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Added · 2" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      within(dialog).getByRole("button", { name: "Changed · 1" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      within(dialog).getByRole("button", { name: "Deleted · 1" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(within(dialog).getByText("old-deploy")).toBeVisible();
    expect(within(dialog).getByText("code-review")).not.toBeVisible();
    const legend = (name: string) =>
      within(dialog).getByRole("button", { name });
    const follows = (first: HTMLElement, second: HTMLElement) =>
      (first.compareDocumentPosition(second) &
        Node.DOCUMENT_POSITION_FOLLOWING) !==
      0;
    expect(follows(legend("Added · 2"), legend("Changed · 1"))).toBe(true);
    expect(follows(legend("Changed · 1"), legend("Deleted · 1"))).toBe(true);
    expect(batches).toEqual([]);
  });

  it("sends the deletion with the tree it was confirmed against, once confirmed", async () => {
    const batches: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: PENDING },
      batch: finished({
        proposed: [proposal(CODE_REVIEW, 101), proposal(TDD, 12)],
        failed: [],
      }),
      batches,
    });
    renderHarness();
    await tickThree();
    await userEvent.click(box("old-deploy"));
    await userEvent.click(proposeChanges());
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 4 changes",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Propose 4 changes" }),
    );

    await within(dialog).findByRole("heading", {
      name: "Proposed 2 of 4 changes",
    });
    expect(batches).toHaveLength(1);
    expect(batches[0]?.items).toEqual(
      expect.arrayContaining([...THREE, requestOf(OLD_DEPLOY)]),
    );
    expect(batches[0]?.items).toHaveLength(4);
  });

  it("sends nothing when the confirmation is cancelled", async () => {
    const batches: Record<string, unknown>[] = [];
    stubHarnessServer({ read: { body: PENDING }, batches });
    renderHarness();
    await screen.findByRole("checkbox", { name: "Select code-review skill" });
    await userEvent.click(box("code-review"));
    await userEvent.click(box("old-deploy"));
    await userEvent.click(proposeChanges());
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 2 changes",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(batches).toEqual([]);
  });

  it("blocks the confirmation when a deleted item is not in the next release", async () => {
    const batches: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: {
        body: withStages(RELEASED, {
          proposal: [
            row("pending-proposal", "code-review", "not-yet-proposed", {
              change: "addition",
            }),
            // Only ever on its proposal branch: no default-branch tree.
            row("pending-proposal", "old-deploy", "not-yet-proposed", {
              change: "deletion",
              remoteTree: null,
            }),
          ],
        }),
      },
      batches,
    });
    renderHarness();
    await screen.findByRole("checkbox", { name: "Select code-review skill" });
    await userEvent.click(box("code-review"));
    await userEvent.click(box("old-deploy"));
    await userEvent.click(proposeChanges());
    const dialog = await screen.findByRole("dialog", {
      name: "Propose 2 changes",
    });

    const confirm = within(dialog).getByRole("button", {
      name: "Propose 2 changes",
    });
    expectTooltipCause(confirm, "Not in the next release");
    expect(
      within(dialog).getByText(
        sentence(
          "old-deploy isn't in the next release, so there is nothing to delete. Select Close, then deselect it.",
        ),
      ),
    ).toBeVisible();
    // The sentence names the leave control as it reads beside the failure.
    expect(
      within(dialog).getAllByRole("button", { name: "Close" }).at(-1),
    ).toHaveTextContent("Close");
    await userEvent.click(confirm);

    expect(batches).toEqual([]);
  });
});

describe("reopening a run after a reload", () => {
  it("reopens the dialog on a running run with its progress so far, then follows it to the Report", async () => {
    stepTimers();
    const midway = runningAfter([landed(CODE_REVIEW, 101)], RELEASE_NOTES);
    stubHarnessServer({
      read: { body: PENDING },
      batch: {
        running: midway.body,
        progress: [
          midway,
          midway,
          ...finished({
            proposed: [
              proposal(CODE_REVIEW, 101),
              proposal(RELEASE_NOTES, 102),
              proposal(TDD, 12),
            ],
            failed: [],
          }).progress,
        ],
      },
    });

    renderHarness();

    const dialog = await screen.findByRole("dialog", {
      name: "Propose 3 changes",
    });
    expect(
      await within(dialog).findByRole("link", {
        name: "Pull request #101, opens in a new tab",
      }),
    ).toBeInTheDocument();
    const spinning = (name: string) =>
      within(dialog)
        .getByText(name)
        .closest("li")
        ?.querySelector("[data-spinner]") ?? null;
    expect(spinning("release-notes")).not.toBeNull();
    expect(spinning("code-review")).toBeNull();
    expect(
      within(dialog).getByRole("group", { name: "Added · 2" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("group", { name: "Changed · 1" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Proposing…" }),
    ).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(1000);

    expect(
      await within(dialog).findByRole("heading", {
        name: "Proposed 3 of 3 changes",
      }),
    ).toBeInTheDocument();
    const footer = within(dialog).getAllByRole("button", { name: "Close" });
    await userEvent.click(footer[footer.length - 1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("opens no dialog when no run is going", async () => {
    stubHarnessServer({ read: { body: PENDING } });

    renderHarness();

    await screen.findByRole("checkbox", { name: "Select code-review skill" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
