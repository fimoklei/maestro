import type {
  HarnessStageRow,
  PromoteError,
  ProposalActionError,
  ReadPromptError,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import type { NoticeContent } from "../ui/notice";
import {
  installHarnessHooks,
  ON_DISK,
  openPane,
  openRowMenu,
  promoteRow,
  renderHarness,
  row,
  stubHarnessServer,
  withStages,
} from "./harness-flow-fixture";
import { promoteNotice, proposalNotice } from "./notice-copy";
import { harnessPromptReadNotice } from "./prompt-copy";
import { pullRequest } from "./stage-row-fixture";

installHarnessHooks();

const REVIEW = "Pending review";

const STATE = withStages(ON_DISK, {
  proposal: [
    row("pending-proposal", "lint-rules", "not-yet-proposed"),
    row("pending-proposal", "pr-review", "not-yet-proposed", {
      type: "prompt",
      path: ".maestro/prompts/pr-review.md",
      branch: "maestro/prompt.pr-review",
      onDisk: true,
    }),
  ],
  review: [
    row("pending-review", "tdd", "pull-request-missing"),
    row("pending-review", "grilling", "proposal-closed", {
      requests: [pullRequest(45, "grilling")],
    }),
    row("pending-review", "pr-review", "waiting-for-review", {
      type: "prompt",
      path: ".maestro/prompts/pr-review.md",
      branch: "maestro/prompt.pr-review",
      requests: [pullRequest(46, "prompt.pr-review")],
      onDisk: true,
    }),
  ],
});

type Refused = {
  name: string;
  stage: string;
  press: () => Promise<void>;
  notice: NoticeContent | null;
};

const pressItem =
  (
    name: string,
    stage: string,
    item: string,
    type: HarnessStageRow["type"] = "skill",
  ) =>
  async () => {
    const menu = await openRowMenu(name, stage, type);
    await userEvent.click(within(menu).getByRole("menuitem", { name: item }));
  };

const refusal = (status: number, code: string) =>
  new HttpError(status, "refused", code);

const PROPOSE: Refused = {
  name: "lint-rules",
  stage: "Pending proposal",
  press: () => promoteRow("lint-rules"),
  notice: promoteNotice(refusal(502, "promote-failed"), "skill"),
};
const CREATE: Refused = {
  name: "tdd",
  stage: REVIEW,
  press: pressItem("tdd", REVIEW, "Create pull request"),
  notice: proposalNotice(refusal(409, "request-gone")),
};
const REOPEN: Refused = {
  name: "grilling",
  stage: REVIEW,
  press: pressItem("grilling", REVIEW, "Reopen proposal"),
  notice: proposalNotice(refusal(409, "request-gone")),
};
const EDIT: Refused = {
  name: "pr-review",
  stage: "Pending proposal",
  press: pressItem("pr-review", "Pending proposal", "Edit prompt", "prompt"),
  notice: harnessPromptReadNotice(refusal(404, "prompt-missing")),
};

const refuseAll = (
  held: { promptRead?: Promise<void>; promote?: Promise<void> } = {},
) =>
  stubHarnessServer({
    read: { body: STATE },
    promote: {
      body: { error: "promote-failed" } satisfies { error: PromoteError },
      status: 502,
    },
    promoteHeldUntil: held.promote,
    proposal: {
      body: { error: "request-gone" } satisfies { error: ProposalActionError },
      status: 409,
    },
    promptRead: {
      body: { error: "prompt-missing" } satisfies { error: ReadPromptError },
      status: 404,
      heldUntil: held.promptRead,
    },
  });

const hold = () => {
  let release = () => {};
  const until = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { until, release: () => release() };
};

const settled = async () => {
  const reread = await screen.findByRole("button", { name: "Re-read Harness" });
  await waitFor(() => expect(reread).not.toHaveAttribute("aria-busy"));
};

const expectOnlyNotice = async ({ name, notice }: Refused) => {
  const pane = within(
    await screen.findByRole("complementary", { name: `${name} detail` }),
  );
  await waitFor(() =>
    expect(pane.getByRole("alert")).toHaveTextContent(
      String(notice?.label ?? "no notice"),
    ),
  );
};

const expectNoNotice = async ({
  name,
  stage,
}: Pick<Refused, "name" | "stage">) => {
  const pane = within(await openPane(name, stage));
  expect(pane.getByText(stage)).toBeInTheDocument();
  expect(pane.queryByRole("alert")).toBeNull();
};

describe("the notice of the last refused row action", () => {
  it.each([
    ["Propose change, then Create pull request", PROPOSE, CREATE],
    ["Create pull request, then Propose change", CREATE, PROPOSE],
    ["Propose change, then Reopen proposal", PROPOSE, REOPEN],
    ["Reopen proposal, then Propose change", REOPEN, PROPOSE],
    ["Edit prompt, then Propose change", EDIT, PROPOSE],
    ["Propose change, then Edit prompt", PROPOSE, EDIT],
    ["Edit prompt, then Create pull request", EDIT, CREATE],
    ["Create pull request, then Edit prompt", CREATE, EDIT],
  ])("shows on its own row alone: %s", async (_, first, second) => {
    refuseAll();
    renderHarness();
    await settled();
    await first.press();
    await expectOnlyNotice(first);
    await settled();

    await second.press();

    await expectOnlyNotice(second);
    await settled();
    await expectNoNotice(first);
  });

  it("shows a refused Edit prompt that arrives after a later press, on its own row alone", async () => {
    const read = hold();
    refuseAll({ promptRead: read.until });
    renderHarness();
    await settled();
    await EDIT.press();
    await PROPOSE.press();
    await expectOnlyNotice(PROPOSE);

    read.release();

    await expectOnlyNotice(EDIT);
    await expectNoNotice(PROPOSE);
    await expectNoNotice({ name: "pr-review", stage: REVIEW });
  });

  it("keeps a running Propose change busy when a refused Edit prompt arrives, then shows its refusal", async () => {
    const read = hold();
    const push = hold();
    refuseAll({ promptRead: read.until, promote: push.until });
    renderHarness();
    await settled();
    await EDIT.press();
    await PROPOSE.press();
    read.release();
    await expectOnlyNotice(EDIT);

    expect(
      screen.getByRole("button", {
        name: /lint-rules skill in Pending proposal/,
      }),
    ).toHaveAttribute("aria-busy", "true");

    push.release();

    await expectOnlyNotice(PROPOSE);
    await expectNoNotice(EDIT);
  });

  it("shows a refused Withdraw proposal on its row once its dialog closes, after a late Edit prompt refusal", async () => {
    const read = hold();
    refuseAll({ promptRead: read.until });
    renderHarness();
    await settled();
    await EDIT.press();
    await pressItem("grilling", REVIEW, "Withdraw proposal")();
    const dialog = await screen.findByRole("dialog");
    read.release();
    await screen.findByRole("complementary", {
      name: "pr-review detail",
      hidden: true,
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Withdraw proposal" }),
    );
    await within(dialog).findByRole("alert");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    await openPane("grilling", REVIEW);

    await expectOnlyNotice(REOPEN);
  });

  it("leaves no row notice behind a press that opens a dialog", async () => {
    refuseAll();
    renderHarness();
    await settled();
    await PROPOSE.press();
    await expectOnlyNotice(PROPOSE);

    await pressItem("grilling", REVIEW, "Withdraw proposal")();
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    const pane = within(
      screen.getByRole("complementary", { name: "lint-rules detail" }),
    );
    expect(pane.queryByRole("alert")).toBeNull();
  });
});
