import type { HarnessState } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  installHarnessHooks,
  RELEASED,
  renderHarness,
  row,
  stubHarnessServer,
  withStages,
} from "./harness-flow-fixture";
import { pullRequest } from "./stage-row-fixture";

installHarnessHooks();

describe("proposal actions", () => {
  const CONNECTED: HarnessState = {
    ...RELEASED,
    freshness: {
      outcome: "fetched",
      lastFetchedAt: "2026-08-03T11:56:00.000Z",
    },
  };

  const openRowMenu = async (skill: string, stage = "Pending review") => {
    await userEvent.click(
      await screen.findByRole("button", {
        name: `Actions for ${skill} skill in ${stage}`,
      }),
    );
    return screen.findByRole("menu");
  };

  const press = async (skill: string, name: RegExp) => {
    const menu = await openRowMenu(skill);
    await userEvent.click(within(menu).getByRole("menuitem", { name }));
  };

  it("names one skill's two menus apart, by the stage each belongs to", async () => {
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          proposal: [row("pending-proposal", "tdd", "new-local-work")],
          review: [
            row("pending-review", "tdd", "waiting-for-review", {
              requests: [pullRequest(45)],
            }),
          ],
        }),
      },
    });
    renderHarness();

    expect(
      (await screen.findAllByRole("button", { name: /^Actions for tdd/ })).map(
        (trigger) => trigger.getAttribute("aria-label"),
      ),
    ).toEqual([
      "Actions for tdd skill in Pending proposal",
      "Actions for tdd skill in Pending review",
    ]);
  });

  it("names a skill's and a prompt's menus apart when they share a name and a stage", async () => {
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          proposal: [
            row("pending-proposal", "tdd", "not-yet-proposed"),
            row("pending-proposal", "tdd", "not-yet-proposed", {
              type: "prompt",
              path: ".maestro/prompts/tdd.md",
              branch: "maestro/prompt.tdd",
            }),
          ],
        }),
      },
    });
    renderHarness();

    expect(
      (await screen.findAllByRole("button", { name: /^Actions for tdd/ })).map(
        (trigger) => trigger.getAttribute("aria-label"),
      ),
    ).toEqual([
      "Actions for tdd skill in Pending proposal",
      "Actions for tdd prompt in Pending proposal",
    ]);
  });

  it("holds every action and every link for an open request", async () => {
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          review: [
            row("pending-review", "tdd", "waiting-for-review", {
              requests: [pullRequest(45)],
            }),
          ],
        }),
      },
    });
    renderHarness();

    const menu = await openRowMenu("tdd");

    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["View pull request", "Withdraw proposal"]);
  });

  it("withdraws only after the approved confirmation, and closes that request", async () => {
    const proposals: { action: string; body: Record<string, unknown> }[] = [];
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          review: [
            row("pending-review", "tdd", "waiting-for-review", {
              requests: [pullRequest(45)],
            }),
          ],
        }),
        afterPromote: withStages(CONNECTED, {}),
      },
      proposals,
    });
    renderHarness();

    await press("tdd", /^withdraw proposal$/i);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(
      "This replaces the skill folder in your clone with its copy in the next release, closes the pull request and deletes the proposal branch. You can't recover your changes.",
    );
    // Retracting is not the publishing action, so it takes no amber fill (#876).
    expect(
      within(dialog).getByRole("button", { name: "Withdraw proposal" }),
    ).not.toHaveClass("bg-amber-11");
    expect(proposals).toEqual([]);

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Withdraw proposal" }),
    );

    await waitFor(() =>
      expect(proposals).toEqual([
        {
          action: "withdraw",
          body: {
            type: "skill",
            name: "tdd",
            number: 45,
            effect: "replaced",
          },
        },
      ]),
    );
  });

  it("closes nothing when the confirmation is cancelled", async () => {
    const proposals: { action: string; body: Record<string, unknown> }[] = [];
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          review: [
            row("pending-review", "tdd", "waiting-for-review", {
              requests: [pullRequest(45)],
            }),
          ],
        }),
      },
      proposals,
    });
    renderHarness();

    await press("tdd", /^withdraw proposal$/i);
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(proposals).toEqual([]);
  });

  it("creates the missing request", async () => {
    const proposals: { action: string; body: Record<string, unknown> }[] = [];
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          review: [row("pending-review", "tdd", "pull-request-missing")],
        }),
      },
      proposals,
    });
    renderHarness();

    const menu = await openRowMenu("tdd");
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: "Create pull request" }),
    );

    await waitFor(() =>
      expect(proposals).toEqual([
        { action: "create", body: { type: "skill", name: "tdd" } },
      ]),
    );
  });

  it("lists every matching link and no mutation when requests are ambiguous", async () => {
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          review: [
            row("pending-review", "tdd", "multiple-pull-requests", {
              requests: [pullRequest(41), pullRequest(44)],
            }),
          ],
        }),
      },
    });
    renderHarness();

    const menu = await openRowMenu("tdd");

    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["View pull request #41", "View pull request #44"]);
    expect(
      within(menu).getByRole("menuitem", { name: "View pull request #41" }),
    ).toHaveAttribute("href", "https://github.com/acme/harness/pull/41");
  });

  it("reopens a closed proposal, with Propose change behind it", async () => {
    const proposals: { action: string; body: Record<string, unknown> }[] = [];
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          review: [
            row("pending-review", "tdd", "proposal-closed", {
              requests: [pullRequest(45)],
            }),
          ],
        }),
      },
      proposals,
    });
    renderHarness();

    const menu = await openRowMenu("tdd");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([
      "View pull request",
      "Reopen proposal",
      "Propose change",
      "Withdraw proposal",
    ]);

    await userEvent.click(
      within(menu).getByRole("menuitem", { name: "Reopen proposal" }),
    );

    await waitFor(() =>
      expect(proposals).toEqual([
        { action: "reopen", body: { type: "skill", name: "tdd", number: 45 } },
      ]),
    );
  });

  it("states a refused withdrawal in the confirmation, which stays open", async () => {
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          review: [
            row("pending-review", "tdd", "waiting-for-review", {
              requests: [pullRequest(45)],
            }),
          ],
        }),
      },
      proposal: { body: { error: "request-gone" }, status: 409 },
    });
    renderHarness();

    await press("tdd", /^withdraw proposal$/i);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Withdraw proposal" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      /Pull request moved on/i,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("reaches the menu and the confirmation with the keyboard alone", async () => {
    const proposals: { action: string; body: Record<string, unknown> }[] = [];
    stubHarnessServer({
      read: {
        body: withStages(CONNECTED, {
          review: [
            row("pending-review", "tdd", "waiting-for-review", {
              requests: [pullRequest(45)],
            }),
          ],
        }),
      },
      proposals,
    });
    renderHarness();

    const trigger = await screen.findByRole("button", {
      name: "Actions for tdd skill in Pending review",
    });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    const withdraw = within(menu).getByRole("menuitem", {
      name: "Withdraw proposal",
    });
    await waitFor(() => expect(document.activeElement).not.toBe(trigger));
    // Down the menu until the keyboard is on the item, then take it.
    for (let step = 0; step < 4 && document.activeElement !== withdraw; ) {
      await userEvent.keyboard("{ArrowDown}");
      step += 1;
    }
    expect(document.activeElement).toBe(withdraw);
    await userEvent.keyboard("{Enter}");

    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", {
      name: "Withdraw proposal",
    });
    confirm.focus();
    await userEvent.keyboard("{Enter}");

    await waitFor(() =>
      expect(proposals).toEqual([
        {
          action: "withdraw",
          body: {
            type: "skill",
            name: "tdd",
            number: 45,
            effect: "replaced",
          },
        },
      ]),
    );
  });
});
