import type {
  CategoriesProposalCreated,
  CategoriesProposalPreview,
  CategoriesProposalRow,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectTooltipCause, jsonResponse, sentence } from "../test-utils";
import {
  type Answer,
  footerButtons,
  PULL,
  renderPage,
  section,
  stubServer,
} from "./categories-pull-request-test-helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

const createButton = async () =>
  within(await section()).findByRole("button", {
    name: "Create pull request",
  });

const openDialog = async () => {
  await userEvent.click(await createButton());
  return screen.findByRole("dialog", { name: "Create pull request" });
};

describe("the row Propose to Harness", () => {
  it("offers Create pull request for an own list, also where the Harness carries no categories", async () => {
    stubServer({ rows: [{ state: "start" }] });
    renderPage();

    const button = await createButton();
    expect(button).not.toHaveAttribute("aria-disabled");
    const region = await section();
    expect(within(region).getByText("Propose to Harness")).toBeInTheDocument();
    expect(
      within(region).getByText(
        "Propose your categories for the connected Harness. This creates a pull request for review.",
      ),
    ).toBeInTheDocument();
    expect(within(region).queryByText(/Harness release/)).toBeNull();
  });

  it.each<[string, CategoriesProposalRow | Response, string, string]>([
    [
      "an empty own list",
      { state: "empty" },
      "Add or copy at least one category before creating a pull request.",
      "Add a category.",
    ],
    [
      "another contributor's open pull request",
      {
        state: "waiting-on-other",
        author: "mira",
        number: 46,
        url: `${PULL}/46`,
      },
      "mira has pull request #46 open for the Harness categories. Wait until it is merged or closed.",
      "Wait for pull request #46.",
    ],
    [
      "a list over the file's limits",
      { state: "over-limits" },
      "Your list is too large for the Harness categories file. Delete categories before creating a pull request.",
      "Delete categories.",
    ],
    [
      "a Harness or GitHub it couldn't read",
      { state: "unread" },
      "Maestro couldn't read the Harness or GitHub. Select Re-read Categories to try again.",
      "Re-read Categories first.",
    ],
    [
      "a row it couldn't read",
      jsonResponse({ error: "categories-unreadable" }, 500),
      "Maestro couldn't read the Harness or GitHub. Select Re-read Categories to try again.",
      "Re-read Categories first.",
    ],
    [
      "a clone without a GitHub origin",
      { state: "no-usable-origin" },
      "Your clone has no GitHub origin. Point the clone's origin at the Harness repository on GitHub, then select Re-read Categories.",
      "Point the clone's origin at GitHub first.",
    ],
  ])(
    "blocks Create pull request for %s, with its cause",
    async (_, row, text, cause) => {
      stubServer({ rows: [row] });
      renderPage();

      const region = await section();
      expect(
        await within(region).findByText(sentence(text)),
      ).toBeInTheDocument();
      expectTooltipCause(await createButton(), cause);
    },
  );

  it.each([
    [
      "waiting-for-review",
      "Waiting for review",
      "Pull request #45 is open and waiting for a reviewer. It already contains your current categories.",
    ],
    [
      "changes-requested",
      "Changes requested",
      "A reviewer asked for changes on pull request #45. Change your categories, then update the pull request to send them.",
    ],
  ] as const)(
    "states the operator's own pull request, %s, with View on Harness",
    async (status, chip, text) => {
      stubServer({
        rows: [
          {
            state: "own-open",
            status,
            number: 45,
            url: `${PULL}/45`,
            list: "same",
          },
        ],
      });
      renderPage();

      const region = await section();
      expect(await within(region).findByText(text)).toBeInTheDocument();
      expect(within(region).getByText(chip)).toBeInTheDocument();
      expect(
        within(region).queryByRole("button", { name: "Create pull request" }),
      ).toBeNull();
      await userEvent.click(
        within(region).getByRole("link", { name: "View on Harness" }),
      );
      expect(await screen.findByText("Harness screen")).toBeInTheDocument();
    },
  );

  it("sets the status and View on Harness under the sentence, and only the quiet button on the right", async () => {
    stubServer({
      rows: [
        {
          state: "own-open",
          status: "waiting-for-review",
          number: 45,
          url: `${PULL}/45`,
          list: "differs",
        },
      ],
    });
    renderPage();

    const region = await section();
    const button = await within(region).findByRole("button", {
      name: "Update pull request",
    });
    // The name's column holds the sentence, the status and the link.
    const left = within(region).getByText("Propose to Harness").parentElement;
    if (left === null) throw new Error("the row name has no column");
    expect(within(left).getByText("Waiting for review")).toBeInTheDocument();
    expect(
      within(left).getByRole("link", { name: "View on Harness" }),
    ).toBeInTheDocument();
    expect(left).not.toContainElement(button);
    expect(button).toHaveClass("border-edge");
    expect(button).not.toHaveClass("bg-gray-12");
  });

  it("states a pushed branch without a pull request and offers to finish it", async () => {
    stubServer({ rows: [{ state: "pull-request-missing", list: "ready" }] });
    renderPage();

    const region = await section();
    expect(
      await within(region).findByText(
        "The proposal branch is on GitHub without a pull request. You can create one from your current categories.",
      ),
    ).toBeInTheDocument();
    expect(
      within(region).getByText("Pull request missing"),
    ).toBeInTheDocument();
    expect(
      within(region).getByRole("link", { name: "View on Harness" }),
    ).toBeInTheDocument();
    expect(
      within(region).getByRole("button", { name: "Create pull request" }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it("states a merged pull request that is not released yet, with View on Harness", async () => {
    stubServer({
      rows: [
        {
          state: "merged-not-released",
          number: 45,
          url: `${PULL}/45`,
          list: "ready",
        },
      ],
    });
    renderPage();

    const region = await section();
    expect(
      await within(region).findByText(
        "Pull request #45 was merged. Teammates will get these categories with the next Harness release.",
      ),
    ).toBeInTheDocument();
    expect(within(region).getByText("Not yet released")).toBeInTheDocument();
    expect(
      within(region).getByRole("link", { name: "View on Harness" }),
    ).toBeInTheDocument();
    expect(await createButton()).not.toHaveAttribute("aria-disabled");
  });

  it("keeps the merged sentence and blocks Create pull request for an empty list", async () => {
    stubServer({
      rows: [
        {
          state: "merged-not-released",
          number: 45,
          url: `${PULL}/45`,
          list: "empty",
        },
      ],
    });
    renderPage();

    const region = await section();
    expect(
      await within(region).findByText(sentence(/Pull request #45 was merged/)),
    ).toBeInTheDocument();
    expectTooltipCause(await createButton(), "Add a category.");
  });

  it("reads the row again with Re-read Categories", async () => {
    stubServer({ rows: [{ state: "unread" }, { state: "start" }] });
    renderPage();
    await within(await section()).findByText(sentence(/couldn't read/));

    await userEvent.click(
      screen.getByRole("button", { name: "Re-read Categories" }),
    );

    expect(
      await within(await section()).findByText(
        "Propose your categories for the connected Harness. This creates a pull request for review.",
      ),
    ).toBeInTheDocument();
  });
});

describe("the Create pull request dialog", () => {
  it("states what the pull request does and its difference against the next release", async () => {
    stubServer({ rows: [{ state: "start" }] });
    renderPage();

    const dialog = await openDialog();

    expect(
      within(dialog).getByText(
        "This creates a pull request on GitHub that replaces the Harness categories with your list.",
      ),
    ).toBeInTheDocument();
    expect(
      await within(dialog).findByText("Compared with the next release"),
    ).toBeInTheDocument();
    const added = within(dialog).getByRole("group", {
      name: "Added to the Harness · 1",
    });
    expect(within(added).getByText("Planning")).toBeInTheDocument();
    expect(within(added).getByText("1 skill")).toBeInTheDocument();
    const moved = within(dialog).getByRole("group", {
      name: "Moved to another category · 1",
    });
    expect(within(moved).getByText("notes")).toBeInTheDocument();
    expect(within(moved).getByText("No category")).toBeInTheDocument();
    // An empty group is hidden.
    expect(
      within(dialog).queryByRole("group", { name: /Deleted from the Harness/ }),
    ).toBeNull();
    expect(within(dialog).queryByText(/deletes/)).toBeNull();
    expect(
      within(dialog).getByRole("button", { name: "Create pull request" }),
    ).toBeInTheDocument();
  });

  it("confirms with a danger button, without a warning, when the pull request deletes Harness categories", async () => {
    stubServer({
      rows: [{ state: "start" }],
      preview: jsonResponse({
        kind: "changes",
        added: [],
        deleted: [
          { name: "Debugging", skills: 3, prompts: 1 },
          { name: "Review", skills: 0, prompts: 1 },
        ],
        moved: [],
      } satisfies CategoriesProposalPreview),
    });
    renderPage();

    const dialog = await openDialog();

    // The group is neutral, as in the Copy dialog's Replace view, and names
    // what the pull request deletes; no warning repeats it.
    const deleted = await within(dialog).findByRole("group", {
      name: "Deleted from the Harness · 2",
    });
    expect(deleted.outerHTML).not.toMatch(/amber/);
    expect(within(dialog).queryByText(/deletes|no longer/)).toBeNull();
    expect(
      within(dialog).getByRole("button", { name: "Create pull request" }),
    ).toHaveClass("text-red-11");
  });

  it("offers only Close when the list matches the next release", async () => {
    stubServer({
      rows: [{ state: "start" }],
      preview: jsonResponse({
        kind: "unchanged",
      } satisfies CategoriesProposalPreview),
    });
    renderPage();

    const dialog = await openDialog();

    expect(
      await within(dialog).findByText("Your categories match the next release"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "A pull request would change nothing in the Harness.",
      ),
    ).toBeInTheDocument();
    expect(footerButtons(dialog)).toEqual(["Close"]);
  });

  it("still creates the pull request when it cannot compare with the next release", async () => {
    stubServer({
      rows: [{ state: "start" }],
      preview: jsonResponse({
        kind: "uncompared",
      } satisfies CategoriesProposalPreview),
    });
    renderPage();

    const dialog = await openDialog();

    expect(
      await within(dialog).findByText("Couldn't compare with the next release"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Create pull request" }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it("states a refusal the fresh read found, with only Close", async () => {
    stubServer({
      rows: [{ state: "start" }],
      preview: jsonResponse({ error: "proposed-by-other" }, 409),
    });
    renderPage();

    const dialog = await openDialog();

    expect(
      await within(dialog).findByText(
        "Another contributor's pull request is open",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Create pull request" }),
    ).toBeNull();
  });

  it("states a comparison the server never answered without claiming a pull request", async () => {
    stubServer({
      rows: [{ state: "start" }],
      preview: () => Promise.reject(new TypeError("fetch failed")),
    });
    renderPage();

    const dialog = await openDialog();

    expect(
      await within(dialog).findByText("Couldn't compare with the next release"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Select Close, then select Create pull request again.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("The Maestro server didn't respond."),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/may already be open/)).toBeNull();
  });

  it("creates the pull request, closes, and the row states where it stands", async () => {
    const { posts } = stubServer({
      rows: [
        { state: "start" },
        {
          state: "own-open",
          status: "waiting-for-review",
          number: 101,
          url: `${PULL}/101`,
          list: "same",
        },
      ],
    });
    renderPage();
    const dialog = await openDialog();
    await within(dialog).findByText("Compared with the next release");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create pull request" }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(posts).toEqual(["/api/categories/proposal"]);
    expect(
      await screen.findByText(
        "Pull request #101 is open and waiting for a reviewer. It already contains your current categories.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Created pull request #101.",
    );
  });

  it.each<[string, Answer, string, string]>([
    [
      "a failed push",
      jsonResponse({ error: "promote-failed" }, 502),
      "Pull request not created",
      "Your categories stay as they are. Select Close, then select Create pull request again.",
    ],
    [
      "a server that didn't respond",
      () => Promise.reject(new TypeError("fetch failed")),
      "Pull request not confirmed",
      "The Maestro server didn't respond, so the pull request may already be open. Select Close, then check the Harness screen.",
    ],
    [
      "a pushed branch without a pull request",
      jsonResponse({
        pullRequest: { state: "missing", gh: "available" },
      } satisfies CategoriesProposalCreated),
      "Pull request not opened",
      "Your categories are on the branch maestro/list.categories. Select Close, then select Create pull request to open one.",
    ],
  ])("reports %s in the dialog", async (_, create, heading, message) => {
    stubServer({ rows: [{ state: "start" }], create });
    renderPage();
    const dialog = await openDialog();
    await within(dialog).findByText("Compared with the next release");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create pull request" }),
    );

    expect(await within(dialog).findByText(heading)).toBeInTheDocument();
    expect(within(dialog).getByText(sentence(message))).toBeInTheDocument();
    expect(footerButtons(dialog)).toEqual(["Close"]);
  });
});
