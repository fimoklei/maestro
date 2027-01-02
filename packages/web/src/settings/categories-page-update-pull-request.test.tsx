import type {
  CategoriesProposalCreated,
  CategoriesProposalPreview,
  CategoriesProposalRow,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { comparedWithPullRequest } from "../categories/pull-request-copy";
import { expectSentenceCause, jsonResponse, sentence } from "../test-utils";
import {
  footerButtons,
  PULL,
  renderPage,
  section,
  stubServer,
} from "./categories-pull-request-test-helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

const DIFFERS =
  "Pull request #45 is open and waiting for a reviewer. Your categories differ from it. Update the pull request to send them.";
const CONTAINS =
  "Pull request #45 is open and waiting for a reviewer. It already contains your current categories.";

const ownOpen = (
  list: Extract<CategoriesProposalRow, { state: "own-open" }>["list"],
): CategoriesProposalRow => ({
  state: "own-open",
  status: "waiting-for-review",
  number: 45,
  url: `${PULL}/45`,
  list,
});

const UPDATED = jsonResponse({
  pullRequest: { state: "updated", number: 45, url: `${PULL}/45` },
} satisfies CategoriesProposalCreated);

const update = (
  difference: Extract<
    CategoriesProposalPreview,
    { kind: "update" }
  >["difference"],
  deleted: Extract<
    CategoriesProposalPreview,
    { kind: "update" }
  >["deleted"] = [],
) =>
  jsonResponse({
    kind: "update",
    number: 45,
    difference,
    deleted,
  } satisfies CategoriesProposalPreview);

const updateButton = async () =>
  within(await section()).findByRole("button", {
    name: "Update pull request",
  });

const openDialog = async () => {
  await userEvent.click(await updateButton());
  return screen.findByRole("dialog", { name: "Update pull request #45" });
};

describe("the row while the operator's own pull request is open", () => {
  it("offers Update pull request beside the chip and View on Harness", async () => {
    stubServer({ rows: [ownOpen("same")] });
    renderPage();

    const region = await section();
    expect(await within(region).findByText(CONTAINS)).toBeInTheDocument();
    expect(await updateButton()).not.toHaveAttribute("aria-disabled");
    expect(
      within(region).queryByRole("button", { name: "Create pull request" }),
    ).toBeNull();
  });

  it("says when the list differs from the pull request", async () => {
    stubServer({ rows: [ownOpen("differs")] });
    renderPage();

    expect(
      await within(await section()).findByText(DIFFERS),
    ).toBeInTheDocument();
  });

  it.each([
    [
      "empty",
      "Add or copy at least one category before updating the pull request.",
    ],
    [
      "over-limits",
      "Your list is too large for the Harness categories file. Delete categories before creating a pull request.",
    ],
  ] as const)(
    "adds what to do first for a list that is %s and blocks the button",
    async (list, first) => {
      stubServer({ rows: [ownOpen(list)] });
      renderPage();

      const text = `Pull request #45 is open and waiting for a reviewer. ${first}`;
      expect(
        await within(await section()).findByText(text),
      ).toBeInTheDocument();
      expectSentenceCause(await updateButton(), text);
    },
  );
});

describe("the Update pull request dialog", () => {
  it("compares with the pull request and warns of what a merge deletes from the next release", async () => {
    stubServer({
      rows: [ownOpen("differs")],
      preview: update(
        {
          kind: "changes",
          added: [{ name: "Review", skills: 1, prompts: 0 }],
          deleted: [{ name: "Drafts", skills: 0, prompts: 0 }],
          moved: [{ type: "skill", name: "tdd", category: null }],
        },
        [{ name: "Debugging", skills: 2, prompts: 0 }],
      ),
    });
    renderPage();

    const dialog = await openDialog();

    const changes = await within(dialog).findByRole("region", {
      name: comparedWithPullRequest(45),
    });
    expect(
      within(changes).getByRole("heading", {
        level: 3,
        name: comparedWithPullRequest(45),
      }),
    ).toBeInTheDocument();
    expect(dialog).not.toHaveAccessibleDescription();
    expect(
      within(changes).getByRole("group", {
        name: "Added to the pull request · 1",
      }),
    ).toBeInTheDocument();
    expect(
      within(changes).getByRole("group", {
        name: "Deleted from the pull request · 1",
      }),
    ).toBeInTheDocument();
    expect(
      within(changes).getByRole("group", {
        name: "Moved to another category · 1",
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Merging deletes 1 Harness category"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        sentence(
          "The Harness then no longer has Debugging, and 2 skills have no category.",
        ),
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Update pull request" }),
    ).toHaveClass("text-red-11");
  });

  it("offers only Close when the list equals the pull request", async () => {
    stubServer({
      rows: [ownOpen("same")],
      preview: update({ kind: "unchanged" }),
    });
    renderPage();

    const dialog = await openDialog();

    expect(
      await within(dialog).findByText("Your categories match pull request #45"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Change your categories before you update the pull request.",
      ),
    ).toBeInTheDocument();
    expect(footerButtons(dialog)).toEqual(["Close"]);
  });

  it("still updates when it cannot compare with the pull request", async () => {
    stubServer({
      rows: [ownOpen("differs")],
      preview: update({ kind: "uncompared" }),
    });
    renderPage();

    const dialog = await openDialog();

    expect(
      await within(dialog).findByText("Couldn't compare with pull request #45"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "The categories file in pull request #45 contains an error. Update the pull request.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Update pull request" }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it("updates the pull request, closes, and says so", async () => {
    const { posts, bodies } = stubServer({
      rows: [ownOpen("differs"), ownOpen("same")],
      preview: update({
        kind: "changes",
        added: [{ name: "Review", skills: 0, prompts: 0 }],
        deleted: [],
        moved: [],
      }),
      create: UPDATED,
    });
    renderPage();
    const dialog = await openDialog();
    await within(dialog).findByText("Compared with pull request #45");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Update pull request" }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(posts).toEqual(["/api/categories/proposal"]);
    // The server refuses a write the dialog did not show.
    expect(bodies).toEqual([{ previewed: "update" }]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Updated pull request #45.",
    );
    expect(await screen.findByText(CONTAINS)).toBeInTheDocument();
  });

  it("reports a failed push in the words of an update", async () => {
    stubServer({
      rows: [ownOpen("differs")],
      preview: update({ kind: "uncompared" }),
      create: jsonResponse({ error: "promote-failed" }, 502),
    });
    renderPage();
    const dialog = await openDialog();
    await within(dialog).findByText("Couldn't compare with pull request #45");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Update pull request" }),
    );

    expect(
      await within(dialog).findByText("Pull request not updated"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Your categories stay as they are. Select Close, then select Update pull request again.",
      ),
    ).toBeInTheDocument();
  });
});
