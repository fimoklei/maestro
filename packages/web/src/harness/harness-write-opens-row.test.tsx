import type { HarnessState, PromoteError } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { watchNoticeIn } from "../test-utils";
import {
  installHarnessHooks,
  ON_DISK,
  openRowMenu,
  promoteRow,
  renderHarness,
  row,
  stubHarnessServer,
  withStages,
} from "./harness-flow-fixture";
import { pullRequest } from "./stage-row-fixture";

installHarnessHooks();

const PUSHED = {
  branch: "maestro/lint-rules",
  pullRequestUrl:
    "https://github.com/acme/harness/compare/main...maestro/lint-rules?expand=1",
};

const pane = (name: string) =>
  screen.findByRole("complementary", { name: `${name} detail` });

const stageOf = (opened: HTMLElement) =>
  within(opened).getByText("Stage", { selector: "dt" }).nextElementSibling
    ?.textContent;

const close = (name: string) =>
  userEvent.click(screen.getByRole("button", { name: `Close ${name} detail` }));

const expectClosed = (name: string) =>
  waitFor(() =>
    expect(
      screen.queryByRole("complementary", { name: `${name} detail` }),
    ).not.toBeInTheDocument(),
  );

describe("the detail pane a Harness write opens", () => {
  it("opens the row each landed write moved to, also after an earlier write's pane was closed", async () => {
    const before: HarnessState = withStages(ON_DISK, {
      proposal: [row("pending-proposal", "lint-rules", "not-yet-proposed")],
      release: [
        row("pending-release", "code-review", "not-yet-released", {
          onDisk: true,
        }),
      ],
    });
    const promoted: HarnessState = withStages(ON_DISK, {
      review: [row("pending-review", "lint-rules", "pull-request-missing")],
      release: [
        row("pending-release", "code-review", "not-yet-released", {
          onDisk: true,
        }),
      ],
    });
    const withdrawn: HarnessState = withStages(ON_DISK, {
      proposal: [
        row("pending-proposal", "code-review", "not-yet-proposed", {
          onDisk: true,
          remoteTree: "remote-code-review",
        }),
      ],
      review: [row("pending-review", "lint-rules", "pull-request-missing")],
    });
    stubHarnessServer({
      read: { body: before, afterPromote: promoted },
      promote: { body: PUSHED },
      releaseWithdrawal: {
        body: { name: "code-review" },
        thenRead: withdrawn,
      },
    });
    renderHarness();

    await promoteRow("lint-rules");
    const first = await pane("lint-rules");
    await waitFor(() => expect(stageOf(first)).toBe("Pending review"));
    await close("lint-rules");
    await expectClosed("lint-rules");

    const menu = await openRowMenu("code-review", "Pending release");
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: "Withdraw from release" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Withdraw code-review from release",
    });
    const confirm = within(dialog).getByRole("button", {
      name: /^Withdraw from release/,
    });
    await waitFor(() => expect(confirm).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(confirm);

    const second = await pane("code-review");
    expect(stageOf(second)).toBe("Pending proposal");
  });

  it("opens a refused Propose change's row in the stage it was pressed in, and Close keeps it closed", async () => {
    const calls = stubHarnessServer({
      read: {
        body: withStages(ON_DISK, {
          proposal: [row("pending-proposal", "lint-rules", "not-yet-proposed")],
          review: [
            row("pending-review", "lint-rules", "proposal-closed", {
              requests: [pullRequest(45)],
              ownsBranch: true,
            }),
          ],
        }),
      },
      promote: {
        body: { error: "promote-failed" } satisfies { error: PromoteError },
        status: 502,
      },
    });
    renderHarness();

    const { movedIn } = watchNoticeIn();
    const menu = await openRowMenu("lint-rules", "Pending review");
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: /^propose change$/i }),
    );

    const refused = await pane("lint-rules");
    expect(stageOf(refused)).toBe("Pending review");
    expect(await within(refused).findByRole("alert")).toBeInTheDocument();
    expect(movedIn()).toBe(1);
    await close("lint-rules");
    await expectClosed("lint-rules");
    const fetches = () =>
      calls.filter((call) => call.includes("/api/harness/refresh")).length;
    const before = fetches();
    await userEvent.click(
      screen.getByRole("button", { name: "Re-read Harness" }),
    );
    await waitFor(() => expect(fetches()).toBeGreaterThan(before));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Re-read Harness" }),
      ).not.toHaveAttribute("aria-busy", "true"),
    );
    expect(
      screen.queryByRole("complementary", { name: "lint-rules detail" }),
    ).not.toBeInTheDocument();

    const [, inReview] = await screen.findAllByText("lint-rules", {
      selector: "td *",
    });
    await userEvent.click(inReview as HTMLElement);
    const reopened = await pane("lint-rules");
    expect(within(reopened).getByRole("alert")).toBeInTheDocument();
    expect(movedIn()).toBe(0);
  });
});
