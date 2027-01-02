import type {
  CategoryList,
  HarnessState,
  InventoryPrimitive,
} from "@maestro/core";
import type { PromptFile } from "@maestro/core/prompt-file";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RELEASED, row, withStages } from "../harness/harness-flow-fixture";
import { HarnessScreen } from "../harness/harness-screen";
import type {
  CategoryAssignAnswer,
  DeletionChecks,
  PromptEditAnswer,
  PromptReadAnswer,
} from "../server-answer-test-helpers";
import {
  jsonResponse,
  noRunningProposeRun,
  openFootMenu,
  renderWithQuery,
  sentence,
  stubResponse,
} from "../test-utils";
import { NOT_COPIED } from "./prompts-copy";
import { PromptsPanel } from "./prompts-panel";

// Edit prompt starts on Prompts and lands on the Harness view (#1675).

const PR_REVIEW = {
  type: "prompt",
  name: "pr-review",
  description: "Review a pull request.",
  path: ".maestro/prompts/pr-review.md",
  pendingRelease: null,
  text: "Review the pull request at [PR LINK].",
  example: "",
  nameValid: true,
} satisfies InventoryPrimitive;

// The Working Harness differs from the Released harness the list shows.
const WORKING: PromptFile = {
  description: "Review a pull request against the spec.",
  text: "Review [PR LINK] for $ARGUMENTS.\nStart at $1.\n",
  example: "",
};

const IN_CLONE: DeletionChecks = {
  skill: {},
  prompt: {
    "pr-review": {
      inClone: true,
      path: PR_REVIEW.path,
      workingTree: "blob-1",
      ownChange: false,
      localOnly: false,
    },
  },
};

const editedRow = (change: "edit" | "addition"): HarnessState =>
  withStages(RELEASED, {
    proposal: [
      row("pending-proposal", "pr-review", "not-yet-proposed", {
        type: "prompt",
        path: PR_REVIEW.path,
        branch: "maestro/prompt.pr-review",
        change,
      }),
    ],
  });

const PROMPT_MISSING: PromptReadAnswer = {
  body: { error: "prompt-missing" },
  status: 404,
};

function stubServer(options: {
  read?: PromptReadAnswer;
  /** The Harness read once the edit landed. */
  edited?: HarnessState;
  /** The Harness read before any edit. */
  harness?: HarnessState;
  prompts?: InventoryPrimitive[];
  edit?: PromptEditAnswer;
  /** The prompt's category before the edit; none by default. */
  category?: string;
  assign?: CategoryAssignAnswer | "unanswered";
}) {
  const reads: unknown[] = [];
  const edits: unknown[] = [];
  const assigns: unknown[] = [];
  const names = ["Docs", "Planning"];
  let assignments: CategoryList["assignments"] =
    options.category === undefined
      ? []
      : [{ type: "prompt", name: "pr-review", category: options.category }];
  const list = (): CategoryList => ({
    categories: names.map((name) => ({
      name,
      skills: 0,
      prompts: assignments.filter((each) => each.category === name).length,
    })),
    assignments,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const running = noRunningProposeRun(input);
      if (running !== null) return running;
      if (url.startsWith("/api/inventory/primitives")) {
        return jsonResponse({
          primitives: options.prompts ?? [PR_REVIEW],
          unreadTypes: [],
        });
      }
      if (url === "/api/harness/primitive/delete/check") {
        return jsonResponse(IN_CLONE);
      }
      if (url === "/api/harness/prompt/read") {
        reads.push(JSON.parse(String(init?.body)));
        return stubResponse(options.read ?? { body: WORKING });
      }
      if (url === "/api/categories/assign") {
        const body = JSON.parse(String(init?.body));
        assigns.push(body);
        if (options.assign === "unanswered") {
          return new Promise<Response>(() => {});
        }
        if (options.assign !== undefined) return stubResponse(options.assign);
        assignments = [
          ...assignments.filter((each) => each.name !== body.items[0].name),
          ...(body.category === null
            ? []
            : [{ ...body.items[0], category: body.category }]),
        ];
        return jsonResponse(list());
      }
      if (url === "/api/categories") {
        return jsonResponse(list());
      }
      if (url === "/api/harness/prompt/edit") {
        edits.push(JSON.parse(String(init?.body)));
        return stubResponse(options.edit ?? { body: { name: "pr-review" } });
      }
      if (url.startsWith("/api/harness")) {
        return jsonResponse(
          edits.length === 0
            ? (options.harness ?? RELEASED)
            : (options.edited ?? editedRow("edit")),
        );
      }
      return jsonResponse({}, 404);
    }),
  );
  return { reads, edits, assigns };
}

function renderPrompts() {
  renderWithQuery(
    <MemoryRouter
      useTransitions={false}
      initialEntries={["/inventory/prompts"]}
    >
      <Routes>
        <Route path="inventory/prompts" element={<PromptsPanel />} />
        <Route path="harness" element={<HarnessScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function openRowMenu() {
  await userEvent.click(
    await screen.findByRole("button", { name: "Actions for pr-review" }),
  );
  return within(await screen.findByRole("menu"));
}

async function openPane() {
  await userEvent.click(
    await screen.findByText("pr-review", { selector: "td *" }),
  );
  return within(
    await screen.findByRole("complementary", { name: "pr-review detail" }),
  );
}

async function editFromMenu() {
  const menu = await openRowMenu();
  await userEvent.click(
    await menu.findByRole("menuitem", { name: "Edit prompt" }),
  );
  return screen.findByRole("dialog", { name: "Edit pr-review" });
}

const confirmOf = (dialog: HTMLElement) =>
  within(dialog).getByRole("button", { name: /^Edit prompt/ });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Prompts — Edit prompt", () => {
  it("lists Edit prompt after Copy prompt, before the divider and Delete prompt", async () => {
    stubServer({});
    renderPrompts();
    const menu = await openRowMenu();

    await waitFor(() =>
      expect(
        menu.getAllByRole("menuitem").map((item) => item.textContent),
      ).toEqual([
        "Copy prompt",
        "Edit prompt",
        "Set category",
        "Delete prompt",
      ]),
    );
    expect(menu.getAllByRole("separator")).toHaveLength(1);
  });

  it("opens the dialog from the pane's secondary button", async () => {
    const { reads } = stubServer({});
    renderPrompts();
    const pane = await openPane();

    await userEvent.click(pane.getByRole("button", { name: "Edit prompt" }));

    await screen.findByRole("dialog", { name: "Edit pr-review" });
    expect(reads).toEqual([{ name: "pr-review" }]);
  });

  it("fills the dialog from the Working Harness, with the name fixed and no source tabs", async () => {
    stubServer({});
    renderPrompts();

    const dialog = within(await editFromMenu());

    expect(dialog.getByText("Name")).toBeInTheDocument();
    expect(dialog.getByText("pr-review")).toBeInTheDocument();
    expect(dialog.queryByRole("textbox", { name: /^Name/ })).toBeNull();
    expect(dialog.queryByRole("radiogroup")).toBeNull();
    expect(dialog.queryByText("Paste text")).toBeNull();
    expect(dialog.getByRole("textbox", { name: /^Description/ })).toHaveValue(
      WORKING.description,
    );
    expect(dialog.getByRole("textbox", { name: /^Prompt text/ })).toHaveValue(
      WORKING.text,
    );
  });

  it("blocks Edit prompt until a field changes, and says why", async () => {
    stubServer({});
    renderPrompts();
    const dialog = await editFromMenu();
    const confirm = confirmOf(dialog);

    expect(confirm).toHaveAttribute("aria-disabled", "true");
    expect(confirm).toHaveAccessibleDescription(
      "Change the description, text, example or category.",
    );

    const description = within(dialog).getByRole("textbox", {
      name: /^Description/,
    });
    await userEvent.type(description, "!");
    await waitFor(() =>
      expect(confirmOf(dialog)).not.toHaveAttribute("aria-disabled"),
    );
    await userEvent.type(description, "{Backspace}");
    await waitFor(() =>
      expect(confirmOf(dialog)).toHaveAttribute("aria-disabled", "true"),
    );
  });

  it("counts a CRLF file as unchanged until a field changes", async () => {
    stubServer({
      read: {
        body: {
          description: "Review it.",
          text: "Line one.\r\nLine two.\r\n",
          example: "",
        },
      },
    });
    renderPrompts();
    const dialog = await editFromMenu();

    expect(confirmOf(dialog)).toHaveAttribute("aria-disabled", "true");
  });

  it("shows a field error only on submit, and sends nothing", async () => {
    const { edits } = stubServer({});
    renderPrompts();
    const dialog = await editFromMenu();
    await userEvent.clear(
      within(dialog).getByRole("textbox", { name: /^Description/ }),
    );

    expect(within(dialog).queryByText("Enter a description.")).toBeNull();
    await userEvent.click(confirmOf(dialog));

    expect(
      await within(dialog).findByText("Enter a description."),
    ).toBeInTheDocument();
    expect(edits).toEqual([]);
  });

  it.each([
    ["Edit", "edit"],
    ["Addition", "addition"],
  ] as const)(
    "lands on the Harness view with the row selected, showing %s",
    async (word, change) => {
      const { edits } = stubServer({ edited: editedRow(change) });
      renderPrompts();
      const dialog = await editFromMenu();
      const text = within(dialog).getByRole("textbox", {
        name: /^Prompt text/,
      });
      await userEvent.clear(text);
      await userEvent.type(text, "Review [[PR LINK] in full.");
      await userEvent.click(confirmOf(dialog));

      const pane = await screen.findByRole("complementary", {
        name: "pr-review detail",
      });
      expect(within(pane).getByText(word)).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(edits).toEqual([
        {
          name: "pr-review",
          description: WORKING.description,
          text: "Review [PR LINK] in full.",
          example: "",
          read: WORKING,
        },
      ]);
    },
  );

  it("lands with nothing selected and no error when the edit restores the default-branch text", async () => {
    stubServer({ edited: RELEASED });
    renderPrompts();
    const dialog = await editFromMenu();
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /^Description/ }),
      "!",
    );
    await userEvent.click(confirmOf(dialog));

    await screen.findByRole("heading", { name: "Harness" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opens again on the Working Harness's fields after Cancel, on Prompt text with no field error", async () => {
    stubServer({});
    renderPrompts();
    const first = await editFromMenu();
    await userEvent.clear(
      within(first).getByRole("textbox", { name: /^Description/ }),
    );
    await userEvent.click(confirmOf(first));
    await within(first).findByText("Enter a description.");
    const toggle = within(
      within(first).getByRole("group", { name: "Prompt text or example" }),
    );
    await userEvent.click(toggle.getByRole("button", { name: "Example" }));
    await userEvent.click(
      within(first).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const again = await editFromMenu();
    const description = within(again).getByRole("textbox", {
      name: /^Description/,
    });
    expect(description).toHaveValue(WORKING.description);
    expect(
      within(
        within(again).getByRole("group", { name: "Prompt text or example" }),
      ).getByRole("button", { name: "Prompt text" }),
    ).toHaveAttribute("aria-pressed", "true");
    // A field error waits for this opening's own submit.
    await userEvent.clear(description);
    expect(within(again).queryByText("Enter a description.")).toBeNull();
  });

  it("writes nothing on Cancel, and works by keyboard alone", async () => {
    const { edits } = stubServer({});
    renderPrompts();
    (
      await screen.findByRole("button", { name: "Actions for pr-review" })
    ).focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("menu");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    const dialog = await screen.findByRole("dialog", {
      name: "Edit pr-review",
    });
    await waitFor(() =>
      expect(
        within(dialog).getByRole("textbox", { name: /^Description/ }),
      ).toHaveFocus(),
    );

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(edits).toEqual([]);
  });
});

const notInClone = (message: string) => ({
  label: "Prompt not in your clone",
  message,
  detail: "pr-review is on github.com/acme/harness but not in your clone.",
});

// The Harness holds a deletion of the prompt that Restore prompt undoes.
const DELETED_HERE = withStages(RELEASED, {
  proposal: [
    row("pending-proposal", "pr-review", "not-yet-proposed", {
      type: "prompt",
      path: PR_REVIEW.path,
      branch: "maestro/prompt.pr-review",
      change: "deletion",
      restorable: true,
    }),
  ],
});

async function expectPaneNotice(notice: ReturnType<typeof notInClone>) {
  const pane = within(
    await screen.findByRole("complementary", { name: "pr-review detail" }),
  );
  expect(await pane.findByText(notice.label)).toBeInTheDocument();
  expect(pane.getByText(sentence(notice.message))).toBeInTheDocument();
  expect(pane.getByText(sentence(notice.detail))).toBeInTheDocument();
}

async function submitChangedText(dialog: HTMLElement, typed: string) {
  const text = within(dialog).getByRole("textbox", { name: /^Prompt text/ });
  await userEvent.clear(text);
  await userEvent.type(text, typed);
  await userEvent.click(confirmOf(dialog));
}

describe("Prompts — the notice of the last refused action", () => {
  const press = async (item: string) => {
    const table = within(await screen.findByRole("grid"));
    await userEvent.click(
      await table.findByRole("button", { name: "Actions for pr-review" }),
    );
    const menu = within(await screen.findByRole("menu"));
    await userEvent.click(await menu.findByRole("menuitem", { name: item }));
  };
  const blockClipboard = () =>
    vi
      .spyOn(navigator.clipboard, "writeText")
      .mockRejectedValue(new Error("denied"));
  const expectOnlyNotice = async (label: string) => {
    const pane = within(
      await screen.findByRole("complementary", { name: "pr-review detail" }),
    );
    await pane.findByText(label);
    expect(pane.getAllByRole("alert")).toHaveLength(1);
  };
  const COPY = { item: "Copy prompt", label: NOT_COPIED.text.label };
  const EDIT = { item: "Edit prompt", label: notInClone("").label };

  it.each([
    ["Copy prompt, then Edit prompt", COPY, EDIT],
    ["Edit prompt, then Copy prompt", EDIT, COPY],
  ])(
    "shows the notice of the last refused action alone: %s",
    async (_, first, second) => {
      userEvent.setup();
      blockClipboard();
      stubServer({ read: PROMPT_MISSING });
      renderPrompts();
      await press(first.item);
      await expectOnlyNotice(first.label);

      await press(second.item);

      await expectOnlyNotice(second.label);
    },
  );

  it("drops a refused Copy prompt once Edit prompt opens its dialog", async () => {
    userEvent.setup();
    blockClipboard();
    stubServer({});
    renderPrompts();
    await press(COPY.item);
    await expectOnlyNotice(COPY.label);

    await press(EDIT.item);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    expect(screen.queryByText(COPY.label)).toBeNull();
  });

  it("leaves no refused Copy prompt behind Delete prompt's dialog", async () => {
    userEvent.setup();
    blockClipboard();
    stubServer({});
    renderPrompts();
    await press(COPY.item);
    await expectOnlyNotice(COPY.label);

    await press("Delete prompt");
    await screen.findByRole("dialog");

    expect(screen.queryByText(COPY.label)).toBeNull();
  });

  it.each([
    ["the row's menu", () => press("Set category")],
    [
      "the pane foot",
      async () => {
        const pane = screen.getByRole("complementary", {
          name: "pr-review detail",
        });
        const menu = await openFootMenu(pane, "pr-review");
        await userEvent.click(
          menu.getByRole("menuitem", { name: "Set category" }),
        );
      },
    ],
  ])("drops a refused Copy prompt on Set category from %s", async (_, set) => {
    userEvent.setup();
    blockClipboard();
    stubServer({});
    renderPrompts();
    await press(COPY.item);
    await expectOnlyNotice(COPY.label);

    await set();

    await waitFor(() => expect(screen.queryByText(COPY.label)).toBeNull());
  });

  it("drops a refused Edit prompt once Copy prompt succeeds", async () => {
    userEvent.setup();
    const copied = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue();
    stubServer({ read: PROMPT_MISSING });
    renderPrompts();
    await press(EDIT.item);
    await expectOnlyNotice(EDIT.label);

    await press(COPY.item);

    await waitFor(() => expect(copied).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(EDIT.label)).toBeNull());
  });

  it("shows a refused Edit prompt that arrives after a refused Copy prompt", async () => {
    userEvent.setup();
    blockClipboard();
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    stubServer({ read: PROMPT_MISSING });
    const served = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) === "/api/harness/prompt/read") await held;
        return served(input, init);
      }),
    );
    renderPrompts();
    await press(EDIT.item);
    await press(COPY.item);
    await expectOnlyNotice(COPY.label);

    release();

    await expectOnlyNotice(EDIT.label);
  });
});

describe("Prompts — Edit prompt refusals", () => {
  it("states a local deletion instead of opening the dialog", async () => {
    stubServer({
      harness: DELETED_HERE,
      read: PROMPT_MISSING,
    });
    renderPrompts();
    await screen.findByText("acme/harness");
    const menu = await openRowMenu();
    await userEvent.click(
      await menu.findByRole("menuitem", { name: "Edit prompt" }),
    );

    await expectPaneNotice(
      notInClone("Select Harness, then select Restore prompt."),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("states a clone that is behind instead of opening the dialog", async () => {
    stubServer({ read: PROMPT_MISSING });
    renderPrompts();
    await screen.findByText("acme/harness");
    const pane = await openPane();

    await userEvent.click(pane.getByRole("button", { name: "Edit prompt" }));

    await expectPaneNotice(
      notInClone(
        "Pull the latest changes in your Git tool, then select Edit prompt again.",
      ),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([
    ["a name that isn't valid", { name: "Fix Tests", nameValid: false }],
    [
      "a pending deletion",
      {
        pendingRelease: {
          change: "deletion",
          renamedTo: null,
          defaultBranch: "main",
        },
      },
    ],
    [
      "a pending rename",
      {
        pendingRelease: {
          change: "rename",
          renamedTo: "review-pr",
          defaultBranch: "main",
        },
      },
    ],
  ] as const)(
    "omits Edit prompt from the menu and blocks it in the pane for %s",
    async (_, over) => {
      const prompt = { ...PR_REVIEW, ...over };
      const { reads } = stubServer({ prompts: [prompt] });
      renderPrompts();
      await userEvent.click(
        await screen.findByRole("button", {
          name: `Actions for ${prompt.name}`,
        }),
      );
      const menu = within(await screen.findByRole("menu"));
      expect(
        menu.getByRole("menuitem", { name: "Copy prompt" }),
      ).toBeInTheDocument();
      expect(menu.queryByRole("menuitem", { name: "Edit prompt" })).toBeNull();
      await userEvent.keyboard("{Escape}");

      await userEvent.click(
        await screen.findByText(prompt.name, { selector: "td *" }),
      );
      const pane = within(
        await screen.findByRole("complementary", {
          name: `${prompt.name} detail`,
        }),
      );
      const button = pane.getByRole("button", { name: "Edit prompt" });
      expect(button).toHaveAttribute("aria-disabled", "true");
      await userEvent.click(button);
      expect(reads).toEqual([]);
    },
  );

  it.each([
    [
      "the file changed",
      { body: { error: "prompt-changed" }, status: 409 },
      {
        label: "Prompt out of date",
        message:
          "Nothing changed. Copy your text, select Close, then select Edit prompt again.",
        detail: "The pr-review file changed after this dialog opened.",
      },
    ],
    [
      "the file is gone",
      { body: { error: "prompt-missing" }, status: 404 },
      {
        label: "Prompt not in your clone",
        message: "Nothing changed. Select Harness, then select Restore prompt.",
        detail:
          "Something removed the pr-review file from your clone after this dialog opened.",
      },
    ],
    [
      "another Harness write runs",
      { body: { error: "import-in-progress" }, status: 409 },
      {
        label: "Harness busy",
        message:
          "Wait for that change to finish, then select Edit prompt again.",
        detail: "Maestro changes one Harness at a time.",
      },
    ],
  ] as const)(
    "keeps the typed text and states it when %s",
    async (_, refusal, notice) => {
      stubServer({ edit: refusal });
      renderPrompts();
      const dialog = await editFromMenu();

      await submitChangedText(dialog, "Review it again.");

      const shown = within(dialog);
      expect(await shown.findByText(notice.label)).toBeInTheDocument();
      expect(shown.getByText(sentence(notice.message))).toBeInTheDocument();
      expect(shown.getByText(sentence(notice.detail))).toBeInTheDocument();
      expect(shown.getByRole("textbox", { name: /^Prompt text/ })).toHaveValue(
        "Review it again.",
      );
      expect(confirmOf(dialog)).not.toHaveAttribute("aria-disabled");
    },
  );
});

const categoryField = (dialog: HTMLElement, value: string) =>
  within(dialog).findByRole("button", { name: `Category ${value}` });

async function pickCategory(dialog: HTMLElement, from: string, to: string) {
  await userEvent.click(await categoryField(dialog, from));
  const menu = within(screen.getByRole("group", { name: "Category" }));
  await userEvent.click(menu.getByRole("option", { name: to }));
}

// The screen's own region; a notice carries a role of its own.
const region = () =>
  screen
    .getAllByRole("status")
    .find((each) => each.classList.contains("sr-only"));

describe("Prompts — Edit prompt's Category field", () => {
  it("shows the prompt's current category, with no hint", async () => {
    stubServer({ category: "Planning" });
    renderPrompts();
    const dialog = await editFromMenu();

    const field = await categoryField(dialog, "Planning");
    expect(field).not.toHaveAccessibleDescription();
    await userEvent.click(field);
    const menu = within(screen.getByRole("group", { name: "Category" }));
    expect(menu.getByRole("option", { name: /Planning/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("closes only the menu on Escape, and returns focus to the field", async () => {
    stubServer({ category: "Planning" });
    renderPrompts();
    const dialog = await editFromMenu();
    await userEvent.click(await categoryField(dialog, "Planning"));
    screen.getByRole("group", { name: "Category" });

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("group", { name: "Category" })).toBeNull();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(await categoryField(dialog, "Planning")).toHaveFocus();
  });

  it("shows No category for a prompt without one", async () => {
    stubServer({});
    renderPrompts();
    const dialog = await editFromMenu();

    expect(await categoryField(dialog, "No category")).toBeInTheDocument();
  });

  it("sets only the category, writing nothing to the Harness, and stays on Prompts", async () => {
    const { edits, assigns } = stubServer({ category: "Planning" });
    renderPrompts();
    const dialog = await editFromMenu();

    await pickCategory(dialog, "Planning", "Docs");
    expect(await categoryField(dialog, "Docs")).toBeInTheDocument();
    await userEvent.click(confirmOf(dialog));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(assigns).toEqual([
      { items: [{ type: "prompt", name: "pr-review" }], category: "Docs" },
    ]);
    expect(edits).toEqual([]);
    expect(screen.queryByRole("heading", { name: "Harness" })).toBeNull();
    await waitFor(() =>
      expect(region()).toHaveTextContent("Category set for pr-review."),
    );
  });

  it("sends a category change once when Edit prompt is pressed twice before the server answers", async () => {
    const { assigns } = stubServer({
      category: "Planning",
      assign: "unanswered",
    });
    renderPrompts();
    const dialog = await editFromMenu();
    await pickCategory(dialog, "Planning", "Docs");
    const confirm = confirmOf(dialog);

    await userEvent.click(confirm);
    expect(confirm).toBeInTheDocument();
    await userEvent.click(confirm);

    expect(assigns).toEqual([
      { items: [{ type: "prompt", name: "pr-review" }], category: "Docs" },
    ]);
  });

  it("writes the text to the Harness, then assigns the category", async () => {
    const { edits, assigns } = stubServer({});
    renderPrompts();
    const dialog = await editFromMenu();

    await pickCategory(dialog, "No category", "Planning");
    await submitChangedText(dialog, "Review it again.");

    await screen.findByRole("complementary", { name: "pr-review detail" });
    expect(edits).toHaveLength(1);
    expect(assigns).toEqual([
      { items: [{ type: "prompt", name: "pr-review" }], category: "Planning" },
    ]);
  });

  it("assigns nothing when only the text changed", async () => {
    const { edits, assigns } = stubServer({ category: "Planning" });
    renderPrompts();
    const dialog = await editFromMenu();

    await submitChangedText(dialog, "Review it again.");

    await screen.findByRole("complementary", { name: "pr-review detail" });
    expect(edits).toHaveLength(1);
    expect(assigns).toEqual([]);
  });

  it("keeps the category under the name the edit answers with", async () => {
    const { assigns } = stubServer({
      category: "Planning",
      edit: { body: { name: "review-pr" } },
    });
    renderPrompts();
    const dialog = await editFromMenu();

    await submitChangedText(dialog, "Review it again.");

    await waitFor(() =>
      expect(assigns).toEqual([
        {
          items: [{ type: "prompt", name: "review-pr" }],
          category: "Planning",
        },
      ]),
    );
  });

  it("keeps the edit and says the category was not set when the assign fails", async () => {
    const { edits } = stubServer({
      assign: {
        body: {
          error: "categories-unreadable",
          configPath: "~/.maestro/config.json",
        },
        status: 500,
      },
    });
    renderPrompts();
    const dialog = await editFromMenu();

    await pickCategory(dialog, "No category", "Planning");
    await submitChangedText(dialog, "Review it again.");

    const shown = within(dialog);
    expect(await shown.findByText("Category not set")).toBeInTheDocument();
    expect(
      shown.getByText(
        sentence(
          "The prompt was edited. Select Close, then select Set category on Prompts.",
        ),
      ),
    ).toBeInTheDocument();
    expect(edits).toHaveLength(1);
    expect(shown.queryByRole("button", { name: /^Edit prompt/ })).toBeNull();
    expect(shown.getByRole("textbox", { name: /^Prompt text/ })).toBeDisabled();
    expect(shown.getByRole("button", { name: /^Category/ })).toBeDisabled();

    await userEvent.click(shown.getByText("Close", { selector: "button" }));

    await screen.findByRole("complementary", { name: "pr-review detail" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Prompts — Edit prompt's Example", () => {
  const WITH_EXAMPLE: PromptFile = {
    ...WORKING,
    example: "Review #12 for the retry loop.\nStart at sync.ts.\n",
  };

  const toggleOf = (dialog: HTMLElement) =>
    within(
      within(dialog).getByRole("group", { name: "Prompt text or example" }),
    );

  const showExample = (dialog: HTMLElement) =>
    userEvent.click(toggleOf(dialog).getByRole("button", { name: "Example" }));

  // Radix registers its outside listener on the next tick, and dismisses on
  // pointerdown.
  const clickOutside = async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
  };

  it("opens on Prompt text, with the current example loaded under Example", async () => {
    stubServer({ read: { body: WITH_EXAMPLE } });
    renderPrompts();
    const dialog = await editFromMenu();

    expect(
      toggleOf(dialog).getByRole("button", { name: "Prompt text" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(dialog).getByRole("textbox", { name: "Prompt text" }),
    ).not.toHaveAccessibleDescription();

    await showExample(dialog);

    const example = within(dialog).getByRole("textbox", { name: "Example" });
    expect(example).toHaveValue(WITH_EXAMPLE.example);
    expect(example).toHaveAccessibleDescription(
      "Add an example of the prompt, or leave empty.",
    );
    expect(
      within(dialog).queryByRole("textbox", { name: "Prompt text" }),
    ).toBeNull();
  });

  it("states what an edit changes as the dialog's description", async () => {
    stubServer({ read: { body: WITH_EXAMPLE } });
    renderPrompts();
    const dialog = await editFromMenu();

    expect(dialog).toHaveAccessibleDescription(
      "Editing changes the prompt file in your clone. Prompts shows the released text until you propose the change and release it.",
    );
  });

  it("keeps both texts while switching", async () => {
    stubServer({ read: { body: WITH_EXAMPLE } });
    renderPrompts();
    const dialog = await editFromMenu();
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Prompt text" }),
      " Be brief.",
    );
    await showExample(dialog);
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Example" }),
      "Be brief.",
    );

    await userEvent.click(
      toggleOf(dialog).getByRole("button", { name: "Prompt text" }),
    );
    expect(
      within(dialog).getByRole("textbox", { name: "Prompt text" }),
    ).toHaveValue(`${WORKING.text} Be brief.`);
    await showExample(dialog);
    expect(
      within(dialog).getByRole("textbox", { name: "Example" }),
    ).toHaveValue(`${WITH_EXAMPLE.example}Be brief.`);
  });

  it("unblocks Edit prompt on an example-only change, and sends it with the read", async () => {
    const { edits } = stubServer({});
    renderPrompts();
    const dialog = await editFromMenu();
    await showExample(dialog);
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Example" }),
      "Review #12.",
    );

    await waitFor(() =>
      expect(confirmOf(dialog)).not.toHaveAttribute("aria-disabled"),
    );
    await userEvent.click(confirmOf(dialog));

    await waitFor(() =>
      expect(edits).toEqual([
        {
          name: "pr-review",
          ...WORKING,
          example: "Review #12.",
          read: WORKING,
        },
      ]),
    );
  });

  it("sends an emptied example as none", async () => {
    const { edits } = stubServer({ read: { body: WITH_EXAMPLE } });
    renderPrompts();
    const dialog = await editFromMenu();
    await showExample(dialog);
    await userEvent.clear(
      within(dialog).getByRole("textbox", { name: "Example" }),
    );
    await userEvent.click(confirmOf(dialog));

    await waitFor(() =>
      expect(edits).toEqual([
        { name: "pr-review", ...WORKING, example: "", read: WITH_EXAMPLE },
      ]),
    );
  });

  it("keeps the dialog open on a click outside once only the example changed", async () => {
    stubServer({});
    renderPrompts();
    const dialog = await editFromMenu();
    await showExample(dialog);
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Example" }),
      "Review #12.",
    );

    await clickOutside();

    expect(screen.getByRole("dialog", { name: "Edit pr-review" })).toBe(dialog);
  });

  // #1742: an example of only spaces or blank lines is no example.
  it("counts an example of only spaces or blank lines as unchanged", async () => {
    stubServer({});
    renderPrompts();
    const dialog = await editFromMenu();
    await showExample(dialog);
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Example" }),
      "  {Enter}{Enter} ",
    );

    expect(confirmOf(dialog)).toHaveAttribute("aria-disabled", "true");
  });

  it("selects Prompt text on a refused submit, showing its error", async () => {
    const { edits } = stubServer({ read: { body: WITH_EXAMPLE } });
    renderPrompts();
    const dialog = await editFromMenu();
    await userEvent.clear(
      within(dialog).getByRole("textbox", { name: "Prompt text" }),
    );
    await showExample(dialog);

    await userEvent.click(confirmOf(dialog));

    expect(
      toggleOf(dialog).getByRole("button", { name: "Prompt text" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(dialog).getByRole("textbox", { name: "Prompt text" }),
    ).toHaveAccessibleDescription(/Enter the prompt text\./);
    expect(edits).toEqual([]);
  });
});
