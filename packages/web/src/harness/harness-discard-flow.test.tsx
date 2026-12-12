import type { HarnessState } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { sentence } from "../test-utils";
import { plainText } from "../ui/phrase";
import { discardBody } from "./dialog-copy";
import {
  harnessRegion,
  installHarnessHooks,
  ON_DISK,
  openPane,
  openRowMenu,
  renderHarness,
  row,
  stubHarnessServer,
  withStages,
} from "./harness-flow-fixture";
import { discardNotice } from "./notice-copy";

installHarnessHooks();

describe("Harness discard", () => {
  // An edit to a skill the default branch holds, never proposed (#1375).
  const EDITED: HarnessState = withStages(ON_DISK, {
    proposal: [
      row("pending-proposal", "code-review", "not-yet-proposed", {
        remoteTree: "remote-code-review",
        onDisk: true,
      }),
    ],
  });

  const GONE: HarnessState = withStages(ON_DISK, { proposal: [] });

  const openDiscard = async () => {
    const menu = await openRowMenu("code-review");
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: /^discard change$/i }),
    );
    return screen.findByRole("dialog", {
      name: "Discard change for code-review",
    });
  };

  it("names Discard change in the row's detail sentence", async () => {
    stubHarnessServer({ read: { body: EDITED } });
    renderHarness();

    const pane = await openPane("code-review");
    expect(
      within(pane).getByText(
        sentence(
          "Your local copy differs from the next release. Select Propose change, or select Discard change to match the next release.",
        ),
      ),
    ).toBeInTheDocument();
  });

  const confirmButton = (dialog: HTMLElement) =>
    within(dialog).getByRole("button", { name: /^discard change$/i });

  const whenReady = (dialog: HTMLElement) =>
    waitFor(() =>
      expect(confirmButton(dialog)).not.toHaveAttribute(
        "aria-disabled",
        "true",
      ),
    );

  const noticeFor = (code: string) => {
    const notice = discardNotice(new HttpError(409, "refused", code), {
      type: "skill",
      name: "code-review",
    });
    if (notice === null) {
      throw new Error(`no discard notice for ${code}`);
    }
    return notice;
  };

  it("states the text for the effect the check returned", async () => {
    stubHarnessServer({
      read: { body: EDITED },
      discardCheck: { body: { effect: "replaced" } },
    });
    renderHarness();

    const dialog = await openDiscard();

    await waitFor(() =>
      expect(dialog).toHaveTextContent(
        plainText(discardBody("skill", "replaced").changes),
      ),
    );
  });

  it("blocks Discard change and states why when the check failed", async () => {
    const discards: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: EDITED },
      discardCheck: { body: { error: "no-answer" }, status: 409 },
      discards,
    });
    renderHarness();
    const dialog = await openDiscard();
    const failed = noticeFor("no-answer");

    expect(await within(dialog).findByText(failed.label)).toBeVisible();
    expect(confirmButton(dialog)).toHaveAttribute("aria-disabled", "true");
    expect(dialog).not.toHaveTextContent(
      plainText(discardBody("skill", "replaced").changes),
    );
    await userEvent.click(confirmButton(dialog));
    expect(discards).toEqual([]);
  });

  it("refuses with Confirmation out of date when the effect changed", async () => {
    stubHarnessServer({
      read: { body: EDITED },
      discard: { body: { error: "confirmation-stale" }, status: 409 },
    });
    renderHarness();
    const dialog = await openDiscard();
    await whenReady(dialog);

    await userEvent.click(confirmButton(dialog));

    expect(
      await within(dialog).findByText(noticeFor("confirmation-stale").label),
    ).toBeVisible();
  });

  it("discards nothing until the dialog is confirmed", async () => {
    const discards: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: EDITED },
      discard: { body: { name: "code-review" } },
      discards,
    });
    renderHarness();

    const dialog = await openDiscard();

    expect(within(dialog).getByText(".apm/skills/code-review")).toBeVisible();
    expect(discards).toEqual([]);
  });

  it("sends the tree the row was read against and the effect it showed, and the row leaves Pending proposal with a toast", async () => {
    const discards: Record<string, unknown>[] = [];
    const promotions: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: EDITED, afterPromote: GONE },
      discard: { body: { name: "code-review" } },
      discards,
      promotions,
    });
    renderHarness();
    const dialog = await openDiscard();
    await whenReady(dialog);

    await userEvent.click(confirmButton(dialog));

    await waitFor(() =>
      expect(discards).toEqual([
        {
          type: "skill",
          name: "code-review",
          seenRemoteTree: "remote-code-review",
          effect: "replaced",
        },
      ]),
    );
    expect(promotions).toEqual([]);
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: /discard change/i }),
      ).toBeNull(),
    );
    expect(
      await screen.findByText(sentence("Discarded change to code-review.")),
    ).toBeInTheDocument();
    expect(harnessRegion()).toBeEmptyDOMElement();
    expect(screen.queryByText("code-review")).toBeNull();
  });

  // #1448 G3: focus stays visible once the discarded row has left.
  it("hands focus to Re-read Harness once the last row is discarded", async () => {
    stubHarnessServer({
      read: { body: EDITED, afterPromote: GONE },
      discard: { body: { name: "code-review" } },
    });
    renderHarness();
    const dialog = await openDiscard();
    await whenReady(dialog);

    await userEvent.click(confirmButton(dialog));

    await waitFor(() => expect(screen.queryByText("code-review")).toBeNull());
    // No row is left, so focus goes to the screen's Re-read.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Re-read Harness" }),
      ).toHaveFocus(),
    );
  });

  it("states a refusal in the dialog and keeps the confirmation standing", async () => {
    stubHarnessServer({
      read: { body: EDITED },
      discard: { body: { error: "already-proposed" }, status: 409 },
    });
    renderHarness();
    const dialog = await openDiscard();
    await whenReady(dialog);

    await userEvent.click(confirmButton(dialog));

    expect(
      await within(dialog).findByText("Change already proposed"),
    ).toBeVisible();
    expect(
      within(dialog).getByText(
        sentence("code-review now has a proposal branch or pull request."),
      ),
    ).toBeVisible();
  });
});
