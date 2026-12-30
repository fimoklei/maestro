import type { HarnessState } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { expectTooltipCause, htmlElement } from "../test-utils";
import {
  harnessGrid,
  installHarnessHooks,
  RELEASED,
  renderHarness,
  row,
  stageHeader,
  stageHeaders,
  stubHarnessServer,
  withStages,
} from "./harness-flow-fixture";
import { pullRequest } from "./stage-row-fixture";

installHarnessHooks();

// A read that failed leaves the cockpit readable and honest: never silently
// current, never blank (#848).
describe("Harness freshness and failed reads", () => {
  const STALE: HarnessState = {
    ...RELEASED,
    freshness: {
      outcome: "fetch-failed",
      lastFetchedAt: "2026-08-03T11:56:00.000Z",
    },
    stages: {
      proposal: {
        outcome: "read",
        rows: [
          row("pending-proposal", "tdd", "not-yet-proposed", {
            requests: [pullRequest(45)],
          }),
        ],
      },
      review: { outcome: "unknown" },
      release: { outcome: "read", rows: [] },
    },
  };

  it("offers Re-read Harness as the one way back, and never Refresh or Retry check", async () => {
    const calls = stubHarnessServer({ read: { body: RELEASED } });
    renderHarness();

    const retry = await screen.findByRole("button", {
      name: "Re-read Harness",
    });
    await waitFor(() => expect(retry).not.toHaveAttribute("aria-busy"));
    await userEvent.click(retry);

    await waitFor(() =>
      expect(
        calls.filter((call) => call === "POST /api/harness/refresh"),
      ).toHaveLength(2),
    );
    expect(
      screen.queryByRole("button", { name: /refresh|retry check/i }),
    ).not.toBeInTheDocument();
  });

  it("fills only Create a release, so the screen states one next step", async () => {
    stubHarnessServer({ read: { body: RELEASED } });
    renderHarness();

    await screen.findByRole("button", { name: /^create a release$/i });
    const filled = [...document.querySelectorAll("button.bg-gray-12")];
    expect(filled.map((button) => button.textContent)).toEqual([
      "Create a release",
    ]);
  });

  it("states a clone whose last commit the check could not read", async () => {
    stubHarnessServer({
      read: { body: RELEASED },
      refresh: { body: { ...RELEASED, cloneSync: "unreadable" } },
    });
    renderHarness();

    expect(
      await screen.findAllByText("Couldn't read your clone's last commit"),
    ).toHaveLength(1);
    expect(
      screen.getByText(
        "Check your clone with your Git tool, then select Re-read Harness.",
      ),
    ).toBeInTheDocument();
  });

  it("waits for the open-time check before stating where the clone stands", async () => {
    let release = () => {};
    const heldUntil = new Promise<void>((resolve) => {
      release = resolve;
    });
    stubHarnessServer({
      read: { body: { ...RELEASED, cloneSync: "unreadable" } },
      refresh: { body: RELEASED, heldUntil },
    });
    renderHarness();

    await screen.findByRole("button", { name: "Create a release" });
    expect(
      screen.getByRole("button", { name: "Re-read Harness" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(
      screen.queryByText("Couldn't read your clone's last commit"),
    ).not.toBeInTheDocument();

    release();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Re-read Harness" }),
      ).not.toHaveAttribute("aria-busy"),
    );
    expect(
      screen.queryByText("Couldn't read your clone's last commit"),
    ).not.toBeInTheDocument();
  });

  it("keeps Create a release available while a re-read runs", async () => {
    const waiting = withStages(RELEASED, {
      release: [row("pending-release", "research", "not-yet-released")],
    });
    stubHarnessServer({
      read: { body: waiting },
      refresh: { body: waiting, heldUntil: new Promise<void>(() => {}) },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: "Create a release",
    });
    expect(
      screen.getByRole("button", { name: "Re-read Harness" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(release).not.toHaveAttribute("aria-disabled");
    expect(release).not.toHaveAttribute("aria-describedby");
  });

  it("marks an out-of-date read red in band 2, after the Harness facts", async () => {
    stubHarnessServer({ read: { body: STALE } });
    renderHarness();

    const read = await screen.findByText("last read 4 min ago");
    expect(screen.getByText("Read failed")).toBeInTheDocument();
    const band = htmlElement(read.closest('[data-band="2"]'));
    expect(
      Array.from(band.querySelectorAll("dt"), (label) => label.textContent),
    ).toEqual(["Origin", "Release"]);
    expect(
      within(band).getByText("Release").compareDocumentPosition(read) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("states one Status out of date notice over a previous read", async () => {
    stubHarnessServer({ read: { body: STALE } });
    renderHarness();

    expect(await screen.findAllByText("Status out of date")).toHaveLength(1);
    expect(
      screen.getByText(
        "GitHub gave no answer, so these rows are from the last read.",
      ),
    ).toBeInTheDocument();
    // The rows stay: what was read last still reads, dated as such.
    expect(screen.getByText("tdd")).toBeInTheDocument();
  });

  const noticeOf = (label: string) =>
    screen.getByText(label).closest('[role="status"]');
  const pressReread = async () => {
    const control = await screen.findByRole("button", {
      name: "Re-read Harness",
    });
    await waitFor(() => expect(control).not.toHaveAttribute("aria-busy"));
    await userEvent.click(control);
  };

  it("moves Status out of date in after a pressed Re-read, never on open", async () => {
    stubHarnessServer({
      read: { body: RELEASED },
      refresh: { body: RELEASED, retry: { body: STALE } },
    });
    renderHarness();
    await pressReread();

    await screen.findByText("Status out of date");
    expect(noticeOf("Status out of date")).toHaveAttribute(
      "data-motion",
      "notice-in",
    );
  });

  it("shows Status out of date at once when the open-time read is stale", async () => {
    stubHarnessServer({ read: { body: STALE } });
    renderHarness();

    await screen.findByText("Status out of date");
    expect(noticeOf("Status out of date")).not.toHaveAttribute("data-motion");
  });

  it("shows where the clone stands at once, though a pressed Re-read found it", async () => {
    stubHarnessServer({
      read: { body: RELEASED },
      refresh: {
        body: RELEASED,
        retry: { body: { ...RELEASED, cloneSync: "unreadable" } },
      },
    });
    renderHarness();
    await pressReread();

    const label = "Couldn't read your clone's last commit";
    await screen.findByText(label);
    expect(noticeOf(label)).not.toHaveAttribute("data-motion");
  });

  it("says GitHub was out of reach when the read went offline", async () => {
    const offline: HarnessState = {
      ...STALE,
      freshness: { ...STALE.freshness, outcome: "offline" },
    };
    stubHarnessServer({ read: { body: offline } });
    renderHarness();

    expect(await screen.findByText("Status out of date")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Maestro couldn't reach GitHub, so these rows are from the last read.",
      ),
    ).toBeInTheDocument();
  });

  it("closes Create a release and every row-menu press while the read is stale", async () => {
    stubHarnessServer({ read: { body: STALE } });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: "Create a release",
    });
    expectTooltipCause(release, "Status out of date");
    expect(release).not.toBeDisabled();
    await userEvent.click(
      screen.getByRole("button", {
        name: "Actions for tdd skill in Pending proposal",
      }),
    );
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).getByRole("menuitem", { name: /^propose change$/i }),
    ).toHaveAttribute("aria-disabled", "true");
    // The link is not a mutation: it reaches GitHub, which is exactly what a
    // stale picture leaves the author to do.
    const link = within(menu).getByRole("menuitem", {
      name: /^view pull request$/i,
    });
    expect(link).not.toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/acme/harness/pull/45",
    );
  });

  // Import, the menu holding Import skills, lives in the panel header, so a
  // confirmed empty Pending
  // proposal drops out like the other two stages (#1224).
  it("draws no Pending proposal group when only Pending proposal is empty", async () => {
    stubHarnessServer({
      read: {
        body: withStages(RELEASED, {
          review: [row("pending-review", "tdd", "waiting-for-review")],
        }),
      },
    });
    renderHarness();

    await stageHeader("Pending review");
    expect(
      (await stageHeaders()).some((header) =>
        header.startsWith("Pending proposal"),
      ),
    ).toBe(false);
    expect(screen.queryByText("No changes yet")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^import$/i }),
    ).toBeInTheDocument();
  });

  it("draws no card, no zero and no rows for a stage nobody could read", async () => {
    stubHarnessServer({
      read: {
        body: {
          ...RELEASED,
          stages: {
            proposal: { outcome: "unknown" },
            review: { outcome: "unavailable" },
            release: { outcome: "read", rows: [] },
          },
        },
      },
    });
    renderHarness();

    expect(
      within(await stageHeader("Pending proposal")).getByText("Status unknown"),
    ).toBeInTheDocument();
    expect(
      within(await stageHeader("Pending review")).getByText(
        "Review status unavailable",
      ),
    ).toBeInTheDocument();
    // The cause and the way through, without first attempting a mutation.
    expect(
      screen.getByText("GitHub gave no answer Maestro can act on."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sign in with gh auth login, then select Re-read Harness.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Maestro reads pull requests through your own gh sign-in.",
      ),
    ).toBeInTheDocument();
    // A confirmed-empty stage's words must never stand in for an unread one.
    expect(screen.queryByText("No changes yet")).not.toBeInTheDocument();
    // Each unread stage keeps its header and one line; neither holds a row.
    expect(
      within(await harnessGrid())
        .getAllByRole("row")
        .filter((each) => each.id !== ""),
    ).toHaveLength(0);
    // Import touches the working tree only, so it survives an unread stage.
    expect(
      screen.getByRole("button", { name: /^import$/i }),
    ).toBeInTheDocument();
  });

  // The unread stage's line names the band's Re-read Harness; the screen has
  // one re-read control, never a second one per stage (#994).
  it("reads GitHub again from the Re-read Harness its unread stage names", async () => {
    const calls = stubHarnessServer({
      read: {
        body: {
          ...RELEASED,
          stages: {
            proposal: { outcome: "read", rows: [] },
            review: { outcome: "unavailable" },
            release: { outcome: "read", rows: [] },
          },
        },
      },
    });
    renderHarness();

    expect(
      await screen.findByText(
        "Sign in with gh auth login, then select Re-read Harness.",
      ),
    ).toBeInTheDocument();
    const reread = screen.getAllByRole("button", { name: "Re-read Harness" });
    expect(reread).toHaveLength(1);
    await waitFor(() => expect(reread[0]).not.toHaveAttribute("aria-busy"));
    await userEvent.click(reread[0] as HTMLElement);

    await waitFor(() =>
      expect(
        calls.filter((call) => call === "POST /api/harness/refresh"),
      ).toHaveLength(2),
    );
  });

  it("leaves release facts readable when the review read failed, and the reverse", async () => {
    stubHarnessServer({
      read: {
        body: {
          ...RELEASED,
          releaseState: "pending-release",
          stages: {
            proposal: { outcome: "read", rows: [] },
            review: { outcome: "unavailable" },
            release: {
              outcome: "read",
              rows: [
                row("pending-release", "research", "not-yet-released", {
                  change: "addition",
                }),
              ],
            },
          },
        },
      },
    });
    renderHarness();

    expect(
      await screen.findByText("Review status unavailable"),
    ).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /research/ })).toHaveTextContent(
      "Addition",
    );
  });
});
