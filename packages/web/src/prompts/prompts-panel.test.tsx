import type { HarnessState, InventoryPrimitive } from "@maestro/core";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RELEASED } from "../harness/harness-flow-fixture";
import { INVENTORY_VIEWS } from "../inventory/inventory-views";
import type {
  DeletionCheckAnswer,
  InventoryAnswer,
} from "../server-answer-test-helpers";
import {
  expectTooltipCause,
  floatHolding,
  hoverOpen,
  jsonResponse,
  noCategories,
  renderWithQuery,
  rowNamed,
  searchMarks,
  sentence,
  stubResponse,
  watchNoticeIn,
} from "../test-utils";
import { NOT_RELEASED_YET, UNKNOWN_FACT_VALUE } from "../ui/band-copy";
import { ToastHost } from "../ui/toast";
import { PromptsPanel } from "./prompts-panel";

const PR_REVIEW = {
  type: "prompt",
  name: "pr-review",
  description: "Review a pull request.",
  path: ".maestro/prompts/pr-review.md",
  pendingRelease: null,
  text: "Review the pull request at [PR LINK].\n\n$ARGUMENTS\n",
  example: "",
  nameValid: true,
} satisfies InventoryPrimitive;

const STANDUP = {
  type: "prompt",
  name: "standup",
  description: "Summarise yesterday.",
  path: ".maestro/prompts/standup.md",
  pendingRelease: null,
  text: "Summarise $1.",
  example: "",
  nameValid: true,
} satisfies InventoryPrimitive;

const WITH_EXAMPLE = {
  type: "prompt",
  name: "bug-report",
  description: "Turn a bug into steps.",
  path: ".maestro/prompts/bug-report.md",
  pendingRelease: null,
  text: "Turn [BUG] into steps.\n",
  example: "Turn the login loop into steps.\n\n  Start on Safari.\n",
  nameValid: true,
} satisfies InventoryPrimitive;

const TDD = {
  type: "skill",
  name: "tdd",
  description: "Test first.",
  path: ".apm/skills/tdd",
  pendingRelease: null,
} satisfies InventoryPrimitive;

const BADLY_NAMED = {
  type: "prompt",
  name: "Review_PR",
  description: "",
  path: ".maestro/prompts/Review_PR.md",
  pendingRelease: null,
  text: "Check the pull request at [PR LINK].",
  example: "",
  nameValid: false,
} satisfies InventoryPrimitive;

const HARNESS: HarnessState = {
  ...RELEASED,
  origin: "github.com/acme/harness",
  github: { kind: "link", url: "https://github.com/acme/harness" },
  latestRelease: { known: true, version: "v1.4.0" },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

// `failing` names the reads that answer 503; `unreadTypes` the types the
// Inventory read could not read.
function stubApi(
  primitives: InventoryPrimitive[],
  failing: readonly string[] = [],
  unreadTypes: InventoryPrimitive["type"][] = [],
  harness: HarnessState = HARNESS,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const none = noCategories(input);
      if (none) return none;
      if (failing.some((path) => url.startsWith(path)))
        return stubResponse({
          body: { error: "unreadable" },
          status: 503,
        } satisfies InventoryAnswer);
      if (url === "/api/harness") return jsonResponse(harness);
      // No prompt in the clone, so Delete prompt stays out of these tests.
      if (url === "/api/harness/primitive/delete/check")
        return stubResponse({
          body: { skill: {}, prompt: {} },
        } satisfies DeletionCheckAnswer);
      return stubResponse({
        body: { primitives, unreadTypes },
      } satisfies InventoryAnswer);
    }),
  );
}

function renderPanel() {
  return renderWithQuery(
    <MemoryRouter
      useTransitions={false}
      initialEntries={["/inventory/prompts"]}
    >
      <PromptsPanel />
      <ToastHost />
    </MemoryRouter>,
  );
}

// Band 2's value beside a fact's label.
const factValue = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

describe("PromptsPanel", () => {
  it("marks the Prompts count with the icon the sidebar shows", async () => {
    stubApi([PR_REVIEW]);
    renderPanel();
    const sidebar = INVENTORY_VIEWS.find((view) => view.type === "prompt");
    const { container } = render(sidebar?.icon);

    const fact = await screen.findByText("Prompts", { selector: "dt" });
    expect(fact.querySelector("svg")?.outerHTML).toBe(container.innerHTML);
  });

  it("lists the released prompts by Name and Description, and no skill", async () => {
    stubApi([TDD, PR_REVIEW, STANDUP]);
    renderPanel();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Prompts" }),
    ).toBeInTheDocument();
    const table = await screen.findByRole("grid", { name: /prompts/i });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(expect.arrayContaining(["Name", "Description"]));
    expect(
      await within(table).findByRole("gridcell", { name: "pr-review" }),
    ).toBeInTheDocument();
    expect(within(table).getByText("Summarise yesterday.")).toBeInTheDocument();
    expect(within(table).queryByText("tdd")).toBeNull();
  });

  it("starts band 2 with Origin, Release and Prompts while the read is current, and ends with the read age", async () => {
    stubApi([TDD, PR_REVIEW, STANDUP]);
    renderPanel();

    expect(await screen.findByText("just now")).toBeInTheDocument();
    await waitFor(() => expect(factValue("Release")).toBe("v1.4.0"));
    expect(factValue("Origin")).toBe("acme/harness");
    expect(factValue("Prompts")).toBe("2");
    expect(screen.queryByText("Not read yet")).toBeNull();
    expect(screen.queryByText("Up to date")).toBeNull();
  });

  it("starts band 2 with Read failed when the Inventory read fails", async () => {
    stubApi([], ["/api/inventory"]);
    renderPanel();

    expect(await screen.findByText("Read failed")).toBeInTheDocument();
  });

  it("starts band 2 with Read failed when the prompt files could not be read", async () => {
    stubApi([TDD], [], ["prompt"]);
    renderPanel();

    expect(await screen.findByText("Read failed")).toBeInTheDocument();
    expect(screen.getByText("Couldn't read the Inventory")).toBeInTheDocument();
  });

  it("states the empty screen when the latest release holds no prompt", async () => {
    stubApi([TDD]);
    renderPanel();

    expect(
      await screen.findByRole("heading", { name: "No released prompts yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Select Import prompts on the Harness screen to add prompts to the Harness.",
      ),
    ).toBeInTheDocument();
  });

  it("gives Filter and Display the empty state's heading when there are no prompts", async () => {
    stubApi([TDD]);
    renderPanel();

    await screen.findByRole("heading", { name: "No released prompts yet" });
    for (const name of ["Filter", "Display"]) {
      expectTooltipCause(
        screen.getByRole("button", { name }),
        "No released prompts yet",
      );
    }
  });

  it("gives Filter and Display the failed-read notice's heading when the read failed", async () => {
    stubApi([], ["/api/inventory"]);
    renderPanel();

    await screen.findByText("Read failed");
    for (const name of ["Filter", "Display"]) {
      expectTooltipCause(
        screen.getByRole("button", { name }),
        "Couldn't read the Inventory",
      );
    }
  });
});

describe("PromptsPanel — Copy prompt", () => {
  const grid = () => screen.getByRole("grid", { name: "Prompts table" });

  // The clipboard user-event attaches to the window, read back as a paste would.
  const clipboard = () => navigator.clipboard.readText();

  async function openPane(name: string) {
    await userEvent.click(
      await within(await screen.findByRole("grid")).findByRole("gridcell", {
        name,
      }),
    );
    return within(await screen.findByRole("complementary"));
  }

  it("copies the released text, placeholders unchanged, from the first row-menu item", async () => {
    const user = userEvent.setup();
    stubApi([PR_REVIEW, STANDUP]);
    renderPanel();

    await user.click(
      await screen.findByRole("button", { name: "Actions for pr-review" }),
    );
    const items = screen.getAllByRole("menuitem");
    expect(items[0]).toHaveTextContent("Copy prompt");
    await user.click(items[0] as HTMLElement);

    expect(await clipboard()).toBe(PR_REVIEW.text);
    expect(
      await screen.findByText(sentence("Copied pr-review.")),
    ).toBeInTheDocument();
  });

  it.each([
    [UNKNOWN_FACT_VALUE, { known: false }],
    [NOT_RELEASED_YET, { known: true, version: null }],
  ] as const)(
    "reads %s for the release, on the band and in the pane",
    async (words, latestRelease) => {
      stubApi([PR_REVIEW], [], [], { ...HARNESS, latestRelease });
      renderPanel();
      await waitFor(() => expect(factValue("Release")).toBe(words));

      const pane = await openPane("pr-review");

      const latest = pane.getByText("Latest release", { selector: "dt" });
      expect(latest.nextElementSibling).toHaveTextContent(words);
    },
  );

  it("shows Type, Latest release and Path, then the text under Prompt", async () => {
    stubApi([PR_REVIEW]);
    renderPanel();
    await waitFor(() => expect(factValue("Release")).toBe("v1.4.0"));

    const pane = await openPane("pr-review");

    const facts = pane
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(facts).toEqual([
      ["Type", "Prompt"],
      ["Latest release", "v1.4.0"],
      ["Path", ".maestro/prompts/pr-review.md"],
      ["Category", "No category"],
    ]);
    const text = pane.getByRole("region", { name: "Prompt" });
    expect(
      within(text).getByRole("heading", { name: "Prompt" }),
    ).toBeInTheDocument();
    expect(text.querySelector("pre")?.textContent).toBe(PR_REVIEW.text);
  });

  it("shows no Prompt or example switch on a prompt without an example", async () => {
    stubApi([PR_REVIEW]);
    renderPanel();

    const pane = await openPane("pr-review");

    expect(
      pane.queryByRole("group", { name: "Prompt or example" }),
    ).not.toBeInTheDocument();
    expect(
      pane.queryByRole("button", { name: "Example" }),
    ).not.toBeInTheDocument();
  });

  it("switches the block between the prompt and its example, as written", async () => {
    const user = userEvent.setup();
    stubApi([WITH_EXAMPLE]);
    renderPanel();

    const pane = await openPane("bug-report");
    const block = pane.getByRole("region", { name: "Prompt or example" });
    const toggle = within(block).getByRole("group", {
      name: "Prompt or example",
    });
    expect(
      within(toggle).getByRole("button", { name: "Prompt" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(block.querySelector("pre")?.textContent).toBe(WITH_EXAMPLE.text);

    await user.click(within(toggle).getByRole("button", { name: "Example" }));

    expect(
      within(toggle).getByRole("button", { name: "Example" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(block.querySelector("pre")?.textContent).toBe(WITH_EXAMPLE.example);
  });

  it("shows the prompt again when another prompt is selected", async () => {
    const user = userEvent.setup();
    const OTHER = { ...WITH_EXAMPLE, name: "bug-triage", text: "Triage $1." };
    stubApi([WITH_EXAMPLE, OTHER]);
    renderPanel();

    const pane = await openPane("bug-report");
    await user.click(pane.getByRole("button", { name: "Example" }));
    await user.click(
      await within(grid()).findByRole("gridcell", { name: "bug-triage" }),
    );

    const block = within(screen.getByRole("complementary")).getByRole(
      "region",
      { name: "Prompt or example" },
    );
    expect(
      within(block).getByRole("button", { name: "Prompt" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(block.querySelector("pre")?.textContent).toBe(OTHER.text);
  });

  it("copies from the pane's primary button and from the Copy prompt text icon", async () => {
    const user = userEvent.setup();
    stubApi([PR_REVIEW, STANDUP]);
    renderPanel();

    const pane = await openPane("standup");
    const primary = pane.getByRole("button", { name: "Copy prompt" });
    expect(primary).toHaveClass("bg-gray-12");
    await user.click(primary);
    expect(await clipboard()).toBe(STANDUP.text);

    await user.click(
      await within(grid()).findByRole("gridcell", { name: "pr-review" }),
    );
    await user.click(
      within(screen.getByRole("complementary")).getByRole("button", {
        name: "Copy prompt text",
      }),
    );
    expect(await clipboard()).toBe(PR_REVIEW.text);
  });

  it("says so in the pane when the browser refuses the clipboard", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new Error("denied"),
    );
    stubApi([PR_REVIEW]);
    renderPanel();

    await user.click(
      await screen.findByRole("button", { name: "Actions for pr-review" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Copy prompt" }));

    const pane = within(await screen.findByRole("complementary"));
    expect(await pane.findByText("Prompt not copied")).toBeInTheDocument();
    expect(
      pane.getByText(
        "The browser blocked the clipboard. Highlight the prompt text. Then copy it yourself.",
      ),
    ).toBeInTheDocument();
  });

  it("moves a refused copy in on the press, stands still when its pane reopens, and moves again on a new press", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async () => {
      throw new Error("denied");
    });
    stubApi([PR_REVIEW]);
    renderPanel();
    const copyFromMenu = async () => {
      await user.click(
        await screen.findByRole("button", { name: "Actions for pr-review" }),
      );
      await user.click(screen.getByRole("menuitem", { name: "Copy prompt" }));
    };
    const closePane = async () => {
      const pane = screen.getByRole("complementary");
      await user.click(
        screen.getByRole("button", { name: "Close pr-review detail" }),
      );
      await waitFor(() => expect(pane).not.toBeInTheDocument());
    };

    const { movedIn } = watchNoticeIn();
    await copyFromMenu();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(movedIn()).toBe(1);
    await closePane();

    await user.click(screen.getByRole("gridcell", { name: "pr-review" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(movedIn()).toBe(0);
    await closePane();

    await copyFromMenu();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(movedIn()).toBe(1);
  });
});

describe("PromptsPanel — Copy example", () => {
  const clipboard = () => navigator.clipboard.readText();

  async function openPane(name: string) {
    await userEvent.click(
      await within(await screen.findByRole("grid")).findByRole("gridcell", {
        name,
      }),
    );
    return within(await screen.findByRole("complementary"));
  }

  async function openRowMenu(
    user: ReturnType<typeof userEvent.setup>,
    name: string,
  ) {
    await user.click(
      await screen.findByRole("button", { name: `Actions for ${name}` }),
    );
    return screen.getAllByRole("menuitem").map((item) => item.textContent);
  }

  it("offers Copy example right after Copy prompt in the row's ⋮, only with an example", async () => {
    const user = userEvent.setup();
    stubApi([WITH_EXAMPLE, PR_REVIEW]);
    renderPanel();

    const withExample = await openRowMenu(user, "bug-report");
    expect(withExample.slice(0, 2)).toEqual(["Copy prompt", "Copy example"]);
    await user.keyboard("{Escape}");

    const without = await openRowMenu(user, "pr-review");
    expect(without).not.toContain("Copy example");
  });

  it("copies the example from the row's ⋮ and names it in the toast", async () => {
    const user = userEvent.setup();
    stubApi([WITH_EXAMPLE]);
    renderPanel();

    await user.click(
      await screen.findByRole("button", { name: "Actions for bug-report" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Copy example" }));

    expect(await clipboard()).toBe(WITH_EXAMPLE.example);
    expect(
      await screen.findByText(sentence("Copied example of bug-report.")),
    ).toBeInTheDocument();
  });

  it("keeps Copy prompt on the prompt text while the block shows the example", async () => {
    const user = userEvent.setup();
    stubApi([WITH_EXAMPLE]);
    renderPanel();

    const pane = await openPane("bug-report");
    await user.click(pane.getByRole("button", { name: "Example" }));
    await user.click(pane.getByRole("button", { name: "Copy prompt" }));

    expect(await clipboard()).toBe(WITH_EXAMPLE.text);
    expect(
      await screen.findByText(sentence("Copied bug-report.")),
    ).toBeInTheDocument();
  });

  it("copies the text on show from the block's icon, named for it", async () => {
    const user = userEvent.setup();
    stubApi([WITH_EXAMPLE]);
    renderPanel();

    const pane = await openPane("bug-report");
    await user.click(pane.getByRole("button", { name: "Copy prompt text" }));
    expect(await clipboard()).toBe(WITH_EXAMPLE.text);

    await user.click(pane.getByRole("button", { name: "Example" }));
    expect(
      pane.queryByRole("button", { name: "Copy prompt text" }),
    ).not.toBeInTheDocument();
    await user.click(pane.getByRole("button", { name: "Copy example text" }));
    expect(await clipboard()).toBe(WITH_EXAMPLE.example);
  });

  it("puts Copy example behind the pane foot's ⋯, only with an example", async () => {
    const user = userEvent.setup();
    stubApi([WITH_EXAMPLE, PR_REVIEW]);
    renderPanel();

    const pane = await openPane("bug-report");
    expect(
      pane.queryByRole("button", { name: "Copy example" }),
    ).not.toBeInTheDocument();
    await user.click(
      pane.getByRole("button", { name: "Actions for bug-report" }),
    );
    expect(screen.getAllByRole("menuitem")[0]).toHaveTextContent(
      "Copy example",
    );
    await user.click(screen.getByRole("menuitem", { name: "Copy example" }));
    expect(await clipboard()).toBe(WITH_EXAMPLE.example);

    await user.click(
      await within(screen.getByRole("grid")).findByRole("gridcell", {
        name: "pr-review",
      }),
    );
    const other = within(screen.getByRole("complementary"));
    await user.click(
      await other.findByRole("button", { name: "Actions for pr-review" }),
    );
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["Set category"]);
  });

  it("shows only the Example notice when the browser refuses the example", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new Error("denied"),
    );
    stubApi([WITH_EXAMPLE]);
    renderPanel();

    await user.click(
      await screen.findByRole("button", { name: "Actions for bug-report" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Copy prompt" }));
    const pane = within(await screen.findByRole("complementary"));
    expect(await pane.findByText("Prompt not copied")).toBeInTheDocument();

    await user.click(pane.getByRole("button", { name: "Example" }));
    await user.click(pane.getByRole("button", { name: "Copy example text" }));

    expect(await pane.findByText("Example not copied")).toBeInTheDocument();
    expect(
      pane.getByText(
        "The browser blocked the clipboard. Highlight the example text. Then copy it yourself.",
      ),
    ).toBeInTheDocument();
    expect(pane.queryByText("Prompt not copied")).not.toBeInTheDocument();
  });
});

describe("PromptsPanel — Name not valid", () => {
  it("marks a badly named file with ⚠ before its name, and its hover card states the rule", async () => {
    stubApi([PR_REVIEW, BADLY_NAMED]);
    renderPanel();

    const cell = await screen.findByRole("gridcell", {
      name: "Name not valid Review_PR",
    });
    expect(within(cell).getByRole("img")).toHaveTextContent("⚠");
    expect(
      screen.getByRole("gridcell", { name: "pr-review" }),
    ).toBeInTheDocument();

    await hoverOpen(within(cell).getByText("Review_PR"));

    const rule = await screen.findByText(
      sentence(
        "A prompt name uses lowercase letters, digits and single hyphens, like pr-review.",
      ),
    );
    const card = within(floatHolding(rule));
    expect(card.getByText("Name not valid")).toBeInTheDocument();
    expect(card.getByText("Review_PR.md")).toBeInTheDocument();
  });

  it("warns in the pane, and Copy prompt still works", async () => {
    const user = userEvent.setup();
    stubApi([BADLY_NAMED]);
    renderPanel();

    await user.click(
      await screen.findByRole("gridcell", { name: "Name not valid Review_PR" }),
    );
    const pane = within(await screen.findByRole("complementary"));
    expect(pane.getByText("Prompt name not valid")).toBeInTheDocument();
    expect(
      pane.getByText(
        sentence(
          "Rename Review_PR in your clone. Use lowercase letters, digits and single hyphens, like pr-review. Copy prompt still works.",
        ),
      ),
    ).toBeInTheDocument();

    await user.click(pane.getByRole("button", { name: "Copy prompt" }));
    expect(await navigator.clipboard.readText()).toBe(BADLY_NAMED.text);
  });
});

describe("PromptsPanel — search", () => {
  it("finds a prompt by a word from its description and counts it as X of N", async () => {
    const user = userEvent.setup();
    stubApi([PR_REVIEW, STANDUP]);
    renderPanel();
    await screen.findByRole("gridcell", { name: "pr-review" });

    await user.type(
      screen.getByRole("searchbox", { name: "Search Prompts" }),
      "yesterday",
    );

    expect(
      screen.getByRole("gridcell", { name: "standup" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("gridcell", { name: "pr-review" })).toBeNull();
    expect(factValue("Prompts")).toBe("1 of 2");
  });

  it("shows one heading when no prompt matches the search", async () => {
    const user = userEvent.setup();
    stubApi([PR_REVIEW, STANDUP]);
    renderPanel();
    await screen.findByRole("gridcell", { name: "pr-review" });

    await user.type(
      screen.getByRole("searchbox", { name: "Search Prompts" }),
      "zzz",
    );

    const heading = screen.getByRole("heading", {
      level: 2,
      name: "No prompts match the search",
    });
    expect(heading.parentElement).toHaveTextContent(
      /^No prompts match the search$/,
    );
  });

  it("marks the matched text in Name and Description", async () => {
    const user = userEvent.setup();
    stubApi([PR_REVIEW, STANDUP]);
    renderPanel();
    await screen.findByRole("gridcell", { name: "pr-review" });

    await user.type(
      screen.getByRole("searchbox", { name: "Search Prompts" }),
      "review",
    );

    expect(
      screen.getByRole("gridcell", { name: "pr-review" }),
    ).toBeInTheDocument();
    expect(
      searchMarks(rowNamed(screen.getByRole("grid"), "pr-review")),
    ).toEqual(["review", "Review"]);
  });

  it("puts the best match first with no sort arrow, and brings the sort back once the search box is empty", async () => {
    const user = userEvent.setup();
    const reviewAll = {
      ...STANDUP,
      name: "review-all",
      description: "Short.",
      path: ".maestro/prompts/review-all.md",
    } satisfies InventoryPrimitive;
    stubApi([PR_REVIEW, reviewAll]);
    renderPanel();
    const table = await screen.findByRole("grid", { name: /prompts/i });
    await screen.findByRole("gridcell", { name: "pr-review" });
    const nameHeader = within(table).getByRole("columnheader", {
      name: /name/i,
    });
    const names = () =>
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.textContent);
    await user.click(within(nameHeader).getByRole("button"));
    const search = screen.getByRole("searchbox", { name: "Search Prompts" });

    await user.type(search, "review");

    expect(names()).toEqual([
      expect.stringContaining("review-all"),
      expect.stringContaining("pr-review"),
    ]);
    expect(nameHeader).toHaveAttribute("aria-sort", "none");

    await user.clear(search);

    expect(names()).toEqual([
      expect.stringContaining("pr-review"),
      expect.stringContaining("review-all"),
    ]);
    expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
  });

  it("finds a prompt by its description while Display hides Description", async () => {
    const user = userEvent.setup();
    stubApi([PR_REVIEW, STANDUP]);
    renderPanel();
    await screen.findByRole("gridcell", { name: "pr-review" });
    await user.click(screen.getByRole("button", { name: "Display" }));
    await user.click(
      await screen.findByRole("menuitemcheckbox", { name: "Description" }),
    );
    await user.keyboard("{Escape}");

    await user.type(
      screen.getByRole("searchbox", { name: "Search Prompts" }),
      "pull request",
    );

    expect(
      screen.getByRole("gridcell", { name: "pr-review" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("gridcell", { name: "standup" })).toBeNull();
  });
});
