import type {
  CategoriesProposalError,
  CategoriesProposalRow,
  CategoryList,
} from "@maestro/core";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pullRequestRow } from "../categories/pull-request-copy";
import {
  expectSentenceCause,
  expectTooltipCause,
  fakeTimeouts,
  focusByKeyboard,
  jsonResponse,
  passTime,
  sentence,
} from "../test-utils";
import {
  type Answer,
  PULL,
  renderPage,
  section,
  stubServer,
} from "./categories-pull-request-test-helpers";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const EMPTY_LIST = () =>
  jsonResponse({ categories: [], assignments: [] } satisfies CategoryList);

const heldRead = () => {
  let land: (response: Response) => void = () => {};
  const read = new Promise<Response>((resolve) => {
    land = resolve;
  });
  return {
    read: (): Promise<Response> => read,
    answer: (row: CategoriesProposalRow) =>
      act(async () => {
        land(jsonResponse(row));
        await read;
      }),
  };
};

const open = async (rows: (CategoriesProposalRow | Answer)[], own?: Answer) => {
  stubServer({ rows, own });
  renderPage();
  return section();
};

const button = (region: HTMLElement) =>
  within(region).getByRole("button", { name: "Create pull request" });

const skeleton = (region: HTMLElement) =>
  region.querySelector(".skeleton-shimmer");

const emptyRow = pullRequestRow({ state: "empty" });
const BRANCH_PUSHED = {
  state: "pull-request-missing",
  list: "ready",
} satisfies CategoriesProposalRow;
const pushedRow = pullRequestRow(BRANCH_PUSHED);
const waiting = pullRequestRow({ state: "reading", listEmpty: false }).blocked;
const WAITING_CAUSE = waiting?.statedIn === "tooltip" ? waiting.cause : "";

describe("the row Propose to Harness while its first read runs", () => {
  it("states that an empty own list needs a category, without waiting for GitHub", async () => {
    const region = await open([heldRead().read], EMPTY_LIST());

    expect(within(region).getByText("Propose to Harness")).toBeInTheDocument();
    expect(
      await within(region).findByText(String(emptyRow.sentence)),
    ).toBeInTheDocument();
    expectSentenceCause(button(region), String(emptyRow.sentence));
  });

  it.each<[string, Answer | undefined]>([
    ["a filled own list", undefined],
    ["an own list it has not read yet", heldRead().read],
  ])(
    "claims no state for %s and shows a skeleton after 1.3 s",
    async (_, own) => {
      fakeTimeouts();
      const region = await open([heldRead().read], own);
      if (own === undefined) await screen.findByText("Planning");

      expectTooltipCause(button(region), WAITING_CAUSE);
      expect(within(region).queryByText(String(emptyRow.sentence))).toBeNull();
      passTime(1000);
      expect(skeleton(region)).toBeNull();
      passTime(400);
      expect(skeleton(region)).not.toBeNull();
    },
  );

  it("keeps a skeleton that showed for 0.5 s, then swaps sentence and button together", async () => {
    fakeTimeouts();
    const proposal = heldRead();
    const region = await open([proposal.read]);
    await screen.findByText("Planning");
    passTime(1400);

    await proposal.answer(BRANCH_PUSHED);
    await act(() => vi.advanceTimersByTimeAsync(10));

    expect(skeleton(region)).not.toBeNull();
    expect(button(region)).toHaveAttribute("aria-disabled", "true");
    passTime(500);
    expect(skeleton(region)).toBeNull();
    expect(
      within(region).getByText(String(pushedRow.sentence)),
    ).toBeInTheDocument();
    expect(button(region)).not.toHaveAttribute("aria-disabled");
  });

  it("opens nothing before the answer and keeps keyboard focus on the button when it lands", async () => {
    const proposal = heldRead();
    const region = await open([proposal.read]);
    await screen.findByText("Planning");
    const waiting = button(region);
    focusByKeyboard(waiting);

    await userEvent.keyboard("{Enter}");
    await userEvent.click(waiting);
    expect(screen.queryByRole("dialog")).toBeNull();

    await proposal.answer({
      state: "own-open",
      status: "waiting-for-review",
      number: 45,
      url: `${PULL}/45`,
      list: "differs",
    });
    const update = await within(region).findByRole("button", {
      name: "Update pull request",
    });
    expect(update).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each<[string, Answer | undefined]>([
    ["an empty own list", EMPTY_LIST()],
    ["a filled own list", undefined],
  ])("marks the row busy until the answer lands, with %s", async (_, own) => {
    const proposal = heldRead();
    const region = await open([proposal.read], own);
    const busy = () =>
      within(region)
        .getByText("Propose to Harness")
        .closest("[aria-busy='true']");

    expect(busy()).not.toBeNull();
    await proposal.answer(BRANCH_PUSHED);
    await within(region).findByText(String(pushedRow.sentence));
    expect(busy()).toBeNull();
  });
});

describe("the row Propose to Harness when the own list changes during its first read", () => {
  it("drops the running read's answer and states the row for the new list", async () => {
    const stale = heldRead();
    const filled = {
      categories: [{ name: "Planning", skills: 0, prompts: 0 }],
      assignments: [],
      added: "Planning",
    } satisfies CategoryList & { added: string };
    let reads = 0;
    const own = () => {
      reads += 1;
      return reads === 1 ? EMPTY_LIST() : jsonResponse(filled);
    };
    const region = await open([stale.read, BRANCH_PUSHED], own);
    await within(region).findByText(String(emptyRow.sentence));

    await userEvent.click(screen.getByRole("button", { name: "Add category" }));
    await userEvent.type(
      within(await screen.findByRole("dialog")).getByRole("textbox"),
      "Planning{Enter}",
    );
    await screen.findByText("Planning");
    await stale.answer({ state: "empty" });

    expect(
      await within(region).findByText(String(pushedRow.sentence)),
    ).toBeInTheDocument();
    expect(button(region)).not.toHaveAttribute("aria-disabled");
  });
});

describe("the row Propose to Harness while Re-read Categories runs", () => {
  it.each<[string, CategoriesProposalRow | Response, CategoriesProposalRow]>([
    ["an answered row", { state: "over-limits" }, { state: "over-limits" }],
    [
      "a row it couldn't read",
      jsonResponse(
        { error: "categories-unreadable" } satisfies {
          error: CategoriesProposalError;
        },
        500,
      ),
      { state: "unread" },
    ],
  ])("keeps %s on screen", async (_, first, shown) => {
    const again = heldRead();
    const region = await open([first, again.read]);
    const previous = sentence(String(pullRequestRow(shown).sentence));
    await within(region).findByText(previous);

    await userEvent.click(
      screen.getByRole("button", { name: "Re-read Categories" }),
    );

    expect(within(region).getByText(previous)).toBeInTheDocument();
    await again.answer(BRANCH_PUSHED);
    expect(
      await within(region).findByText(String(pushedRow.sentence)),
    ).toBeInTheDocument();
  });
});
