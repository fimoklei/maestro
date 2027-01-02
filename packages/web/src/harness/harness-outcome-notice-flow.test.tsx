import type { HarnessState } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { sentence } from "../test-utils";
import {
  installHarnessHooks,
  ON_DISK,
  openRowMenu,
  PLAN,
  renderHarness,
  row,
  stubHarnessServer,
  withStages,
} from "./harness-flow-fixture";
import {
  releasePublishedNotice,
  restoredNotice,
  staleStatusNotice,
} from "./notice-copy";

installHarnessHooks();

// Each notice's own text is asserted in its own flow file; here only which one
// shows, and where.
const noop = () => {};
const stale = staleStatusNotice(
  {
    freshness: {
      outcome: "offline",
      lastFetchedAt: "2026-08-03T11:56:00.000Z",
    },
    latestRelease: { known: true, version: "v0.5.0" },
  },
  noop,
);
if (stale === null) {
  throw new Error("an offline read past a fetch states a notice");
}
const STATUS_OUT_OF_DATE = stale.label;
const SKILL_RESTORED = restoredNotice("skill", false, noop).label;
const RELEASE_PUBLISHED = releasePublishedNotice("v1.3.0", noop).label;

describe("Harness outcome notices", () => {
  const DELETED_ROW: HarnessState = withStages(ON_DISK, {
    proposal: [
      row("pending-proposal", "old-skill", "not-yet-proposed", {
        change: "deletion",
        restorable: true,
      }),
    ],
    // PLAN's added skill, so Create a release has something to publish.
    release: [
      row("pending-release", "research", "not-yet-released", {
        change: "addition",
      }),
    ],
  });

  const STALE_AND_UNREADABLE: HarnessState = {
    ...DELETED_ROW,
    cloneSync: "unreadable",
    freshness: {
      outcome: "offline",
      lastFetchedAt: ON_DISK.freshness.lastFetchedAt,
    },
  };

  // The review stage is what GitHub answered; unread, the status is unknown.
  const UNREAD_REVIEW: HarnessState = {
    ...DELETED_ROW,
    stages: { ...DELETED_ROW.stages, review: { outcome: "unavailable" } },
  };

  const restore = async () => {
    const menu = await openRowMenu("old-skill", "Pending proposal");
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: /^restore skill$/i }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: /restore old-skill/i,
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: /^restore skill$/i }),
    );
  };

  const publish = async () => {
    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );
  };

  const openTimeCheckSettled = async () => {
    const [reread] = screen.getAllByRole("button", { name: "Re-read Harness" });
    await waitFor(() => expect(reread).not.toHaveAttribute("aria-busy"));
  };

  it("shows only the notice that blocks most", async () => {
    stubHarnessServer({
      read: {
        body: STALE_AND_UNREADABLE,
        brokenAfterPromote: { brokenBody: {}, status: 500 },
      },
      refresh: {
        body: STALE_AND_UNREADABLE,
        retry: { brokenBody: {}, status: 500 },
      },
      restore: { body: { name: "old-skill", commit: "local-head" } },
    });
    renderHarness();

    expect(await screen.findByText(STATUS_OUT_OF_DATE)).toBeInTheDocument();
    await openTimeCheckSettled();
    expect(
      screen.queryByText("Couldn't read your clone's last commit"),
    ).toBeNull();

    // The restore's own read fails, and the Harness read after it too.
    await restore();

    expect(
      await screen.findByText("Couldn't read the Harness"),
    ).toBeInTheDocument();
    expect(screen.queryByText(STATUS_OUT_OF_DATE)).toBeNull();
    expect(
      screen.queryByText("Couldn't read your clone's last commit"),
    ).toBeNull();
    expect(screen.queryByText(SKILL_RESTORED)).toBeNull();
  });

  it("shows the next notice once the first clears", async () => {
    stubHarnessServer({
      read: { body: STALE_AND_UNREADABLE },
      refresh: {
        body: STALE_AND_UNREADABLE,
        retry: {
          body: { ...STALE_AND_UNREADABLE, freshness: ON_DISK.freshness },
        },
      },
    });
    renderHarness();
    expect(await screen.findByText(STATUS_OUT_OF_DATE)).toBeInTheDocument();
    await openTimeCheckSettled();

    const [reread] = screen.getAllByRole("button", { name: "Re-read Harness" });
    await userEvent.click(reread as HTMLElement);

    expect(
      await screen.findByText("Couldn't read your clone's last commit"),
    ).toBeInTheDocument();
    expect(screen.queryByText(STATUS_OUT_OF_DATE)).toBeNull();
  });

  it("states a full restore and a full publish in a toast, not the band", async () => {
    stubHarnessServer({
      read: { body: DELETED_ROW },
      refresh: { body: DELETED_ROW },
      restore: { body: { name: "old-skill", commit: "local-head" } },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
    });
    renderHarness();

    await restore();
    expect(
      await screen.findByText(sentence("Restored old-skill.")),
    ).toBeInTheDocument();
    await publish();
    expect(
      await screen.findByText(sentence("Published v1.3.0.")),
    ).toBeInTheDocument();

    expect(screen.queryByText(SKILL_RESTORED)).toBeNull();
    expect(screen.queryByText(RELEASE_PUBLISHED)).toBeNull();
  });

  const bandNotice = async (label: string) =>
    (await screen.findByText(label)).closest("[role]") as HTMLElement;

  it("keeps a partial restore in the band, with its action", async () => {
    stubHarnessServer({
      read: { body: DELETED_ROW },
      refresh: { body: DELETED_ROW, retry: { body: UNREAD_REVIEW } },
      restore: { body: { name: "old-skill", commit: "local-head" } },
    });
    renderHarness();

    await restore();

    const notice = await bandNotice(SKILL_RESTORED);
    expect(
      within(notice).getByRole("button", { name: "Re-read Harness" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(sentence("Restored old-skill."))).toBeNull();
  });

  it("keeps a partial publish in the band, with its action", async () => {
    stubHarnessServer({
      read: { body: DELETED_ROW },
      refresh: { body: DELETED_ROW },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
      inventory: { afterPublish: { brokenBody: {}, status: 500 } },
    });
    renderHarness();

    await publish();

    const notice = await bandNotice(RELEASE_PUBLISHED);
    expect(
      within(notice).getByRole("button", { name: "Re-read Skills" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(sentence("Published v1.3.0."))).toBeNull();
  });

  it("dismisses an outcome and hands focus to Re-read Harness", async () => {
    stubHarnessServer({
      read: { body: DELETED_ROW },
      refresh: { body: DELETED_ROW, retry: { body: UNREAD_REVIEW } },
      restore: { body: { name: "old-skill", commit: "local-head" } },
    });
    renderHarness();
    await restore();
    await screen.findByText(SKILL_RESTORED);

    await userEvent.click(
      screen.getByRole("button", { name: `Close ${SKILL_RESTORED}` }),
    );

    expect(screen.queryByText(SKILL_RESTORED)).toBeNull();
    const reread = screen.getByRole("button", { name: "Re-read Harness" });
    expect(reread).toHaveFocus();

    // Dismissed until the reader runs the action again.
    await userEvent.click(reread);
    await waitFor(() => expect(reread).not.toHaveAttribute("aria-busy"));
    expect(screen.queryByText(SKILL_RESTORED)).toBeNull();

    await restore();
    expect(await screen.findByText(SKILL_RESTORED)).toBeInTheDocument();
  });

  it("hands focus to the next outcome's ✕ when one is dismissed", async () => {
    stubHarnessServer({
      read: { body: DELETED_ROW },
      refresh: { body: DELETED_ROW, retry: { body: UNREAD_REVIEW } },
      restore: { body: { name: "old-skill", commit: "local-head" } },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
      inventory: { afterPublish: { brokenBody: {}, status: 500 } },
    });
    renderHarness();
    await restore();
    await screen.findByText(SKILL_RESTORED);
    await publish();
    await screen.findByText(RELEASE_PUBLISHED);

    await userEvent.click(
      screen.getByRole("button", { name: `Close ${RELEASE_PUBLISHED}` }),
    );

    expect(
      screen.getByRole("button", { name: `Close ${SKILL_RESTORED}` }),
    ).toHaveFocus();
  });

  it("offers no close control on a notice raised on load", async () => {
    const offline: HarnessState = {
      ...ON_DISK,
      freshness: {
        outcome: "offline",
        lastFetchedAt: ON_DISK.freshness.lastFetchedAt,
      },
    };
    stubHarnessServer({ read: { body: offline }, refresh: { body: offline } });
    renderHarness();

    expect(await screen.findByText(STATUS_OUT_OF_DATE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^close /i })).toBeNull();
  });
});
