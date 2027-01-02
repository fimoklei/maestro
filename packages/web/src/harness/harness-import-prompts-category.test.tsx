import type {
  CategoryList,
  ImportPromptCheck,
  ImportPromptsAnswer,
  PromptImportDraft,
} from "@maestro/core";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CATEGORY_NOT_ADDED,
  categoryNotSetAfterImport,
} from "../categories/categories-copy";
import {
  describedWords,
  expectDescription,
  jsonResponse,
  noRunningProposeRun,
  renderAtUrl,
  shownWords,
  watchNoticeIn,
} from "../test-utils";
import {
  chooseFilesSource,
  findBandImport,
  RELEASED,
} from "./harness-flow-fixture";
import { HarnessView } from "./harness-view";
import { IMPORT_ANOTHER_PROMPT } from "./import-prompts-copy";

// Each row's Category in Import prompts, over a server that keeps its own
// category list and lands every prompt it is sent.

type Assignment = CategoryList["assignments"][number];

const listOf = (names: string[], assignments: Assignment[]): CategoryList => ({
  categories: names.map((name) => ({
    name,
    skills: 0,
    prompts: assignments.filter((each) => each.category === name).length,
  })),
  assignments,
});

function stubServer({
  taken = [],
  names = ["Code review", "Docs"],
  assignments = [],
  assign,
  add,
}: {
  taken?: string[];
  names?: string[];
  assignments?: Assignment[];
  assign?: () => Response;
  add?: () => Promise<Response>;
}) {
  const assigned: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const running = noRunningProposeRun(input);
      if (running !== null) return running;
      const body =
        init?.method === "POST" ? JSON.parse(String(init.body)) : null;
      if (url === "/api/harness/prompt/check") {
        return jsonResponse({
          mode: taken.includes(body.name) ? "update" : "add",
          nameBlocker: null,
        } satisfies ImportPromptCheck);
      }
      if (url === "/api/harness/prompts/import") {
        return jsonResponse({
          outcomes: (body.prompts as PromptImportDraft[]).map(
            ({ name, replace }) => ({
              name,
              imported: true,
              mode: replace ? "update" : "add",
            }),
          ),
        } satisfies ImportPromptsAnswer);
      }
      if (url === "/api/categories/assign") {
        assigned.push(body);
        return assign ? assign() : jsonResponse(listOf(names, assignments));
      }
      if (url === "/api/categories") {
        if (add !== undefined && init?.method === "POST") return add();
        return jsonResponse(listOf(names, assignments));
      }
      return jsonResponse(RELEASED);
    }),
  );
  return { assigned };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const promptFile = (fileName: string, category: string | null = null) =>
  new File(
    [
      `---\ndescription: The ${fileName} prompt\n${
        category === null ? "" : `metadata:\n  category: ${category}\n`
      }---\nRun ${fileName}.\n`,
    ],
    fileName,
  );

function fileInput() {
  const input = screen
    .getByRole("dialog", { name: "Import prompts" })
    .querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error("no file input");
  return input;
}

async function openWithFiles(
  user: ReturnType<typeof userEvent.setup>,
  files: File[],
) {
  renderAtUrl(<HarnessView written={null} />, "/harness");
  await user.click(await findBandImport());
  await user.click(
    await screen.findByRole("menuitem", { name: "Import prompts" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Import prompts" });
  await chooseFilesSource(user, dialog);
  await user.upload(fileInput(), files);
  await within(dialog).findAllByRole("checkbox");
  return within(dialog);
}

const categoryOf = (dialog: ReturnType<typeof within>, name: string) =>
  dialog.getByRole("button", { name: `Set category for ${name}` });

describe("Import prompts' Category per row", () => {
  it("floats a row's category menu over the dialog, leaving the rows in place", async () => {
    stubServer({});
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [
      promptFile("release-notes.md"),
      promptFile("standup.md"),
    ]);

    const frame = screen.getByRole("dialog", { name: "Import prompts" });
    await user.click(categoryOf(dialog, "release-notes"));

    const menu = screen.getByRole("group", {
      name: "Set category for release-notes",
    });
    expect(frame).not.toContainElement(menu);
  });

  it("closes a row's category menu on a press outside it, with focus back on the row's control", async () => {
    stubServer({});
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [promptFile("standup.md")]);
    const control = categoryOf(dialog, "standup");

    await user.click(control);
    // The float is modal: a press beside it reaches no control in the dialog.
    await user.pointer({
      keys: "[MouseLeft]",
      target: document.documentElement,
    });

    expect(
      screen.queryByRole("group", { name: "Set category for standup" }),
    ).not.toBeInTheDocument();
    expect(control).toHaveFocus();
  });

  it("starts a new row on the category its front matter names when the list holds it, and saves it after the import", async () => {
    const { assigned } = stubServer({});
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [
      promptFile("release-notes.md", "DOCS"),
      promptFile("standup.md"),
    ]);

    expect(await dialog.findByText("Docs")).toBeInTheDocument();
    expect(categoryOf(dialog, "release-notes")).toHaveTextContent("Docs");
    expect(categoryOf(dialog, "standup")).toHaveTextContent("No category");

    await user.click(dialog.getByRole("button", { name: "Import 2 prompts" }));

    await dialog.findByText(
      "Imported 2 of 2 prompts. On the Harness screen, check them under Pending proposal, then select Propose changes.",
    );
    expect(assigned).toEqual([
      { items: [{ type: "prompt", name: "release-notes" }], category: "Docs" },
    ]);
  });

  it("leaves a row on No category when the list lacks its file's category, with that name waiting in the menu search", async () => {
    const { assigned } = stubServer({});
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [
      promptFile("standup.md", "Rituals"),
    ]);

    const control = categoryOf(dialog, "standup");
    expect(control).toHaveTextContent("No category");
    await user.click(control);
    expect(
      screen.getByRole("combobox", { name: "Search categories" }),
    ).toHaveValue("Rituals");
    expect(
      screen.getByRole("option", { name: "Add category Rituals" }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(dialog.getByRole("button", { name: "Import prompt" }));

    await dialog.findByText(
      "Imported 1 of 1 prompt. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(assigned).toEqual([]);
  });

  it("starts a held row on the held prompt's category, and saves the one picked when it is replaced", async () => {
    const { assigned } = stubServer({
      taken: ["standup"],
      assignments: [{ type: "prompt", name: "standup", category: "Docs" }],
    });
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [
      promptFile("standup.md", "Code review"),
    ]);

    const held = await dialog.findByRole("group", {
      name: /Already in the Harness · 1/,
    });
    await within(held).findByText("Docs");
    expect(categoryOf(dialog, "standup")).toHaveTextContent("Docs");
    await user.click(categoryOf(dialog, "standup"));
    await user.click(screen.getByRole("option", { name: "Code review" }));
    await user.click(dialog.getByRole("checkbox", { name: "standup" }));
    await user.click(dialog.getByRole("button", { name: "Import prompt" }));

    await dialog.findByText(
      "Imported 1 of 1 prompt. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(assigned).toEqual([
      { items: [{ type: "prompt", name: "standup" }], category: "Code review" },
    ]);
  });

  it("states a category not saved in the Report, and still lists the imported prompt", async () => {
    stubServer({ assign: () => new Response(null, { status: 500 }) });
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [
      promptFile("release-notes.md", "Docs"),
    ]);
    await dialog.findByText("Docs");

    await user.click(dialog.getByRole("button", { name: "Import prompt" }));

    const failed = await dialog.findByRole("region", {
      name: "Category not set · 1",
    });
    expect(
      within(failed)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      `release-notes✕${shownWords(categoryNotSetAfterImport("prompt", 1))}`,
    ]);
    const landed = dialog.getByRole("region", { name: "Imported · 1" });
    expect(within(landed).getByText("release-notes")).toBeInTheDocument();
  });

  it("states one reason once for every prompt whose category was not saved", async () => {
    stubServer({ assign: () => new Response(null, { status: 500 }) });
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [
      promptFile("release-notes.md", "Docs"),
      promptFile("standup.md", "Docs"),
    ]);
    await dialog.findAllByText("Docs");

    await user.click(dialog.getByRole("button", { name: "Import 2 prompts" }));

    const failed = await dialog.findByRole("region", {
      name: "Category not set · 2",
    });
    expect(
      within(failed)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      `release-notes, standup✕${shownWords(categoryNotSetAfterImport("prompt", 2))}`,
    ]);
  });

  it("states a refused category add under its row without an alert, and describes the row's category control and checkbox with it", async () => {
    let refuse = (_: Response) => {};
    const refused = new Promise<Response>((resolve) => {
      refuse = resolve;
    });
    stubServer({ add: () => refused });
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [
      promptFile("release-notes.md"),
      promptFile("standup.md"),
    ]);

    await user.click(categoryOf(dialog, "standup"));
    await user.type(
      screen.getByRole("combobox", { name: "Search categories" }),
      "Rituals",
    );
    await user.click(
      screen.getByRole("option", { name: "Add category Rituals" }),
    );
    await user.pointer({
      keys: "[MouseLeft]",
      target: document.documentElement,
    });
    const { movedIn } = watchNoticeIn();
    await act(async () => refuse(new Response(null, { status: 500 })));

    await dialog.findByText(CATEGORY_NOT_ADDED.label);
    expect(movedIn()).toBe(1);
    const control = categoryOf(dialog, "standup");
    expectDescription(control, describedWords(CATEGORY_NOT_ADDED));
    expectDescription(
      dialog.getByRole("checkbox", { name: "standup" }),
      describedWords(CATEGORY_NOT_ADDED),
    );
    expect(
      categoryOf(dialog, "release-notes"),
    ).not.toHaveAccessibleDescription();
    expect(dialog.queryByRole("alert")).toBeNull();
    expect(control).toHaveFocus();

    await user.click(categoryOf(dialog, "standup"));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await dialog.findByText(CATEGORY_NOT_ADDED.label);
    expect(movedIn()).toBe(0);
  });

  it("starts another import without the category picked for the same file before", async () => {
    stubServer({});
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [promptFile("standup.md")]);
    await user.click(categoryOf(dialog, "standup"));
    await user.click(screen.getByRole("option", { name: "Docs" }));
    expect(categoryOf(dialog, "standup")).toHaveTextContent("Docs");
    await user.click(dialog.getByRole("button", { name: "Import prompt" }));
    await user.click(
      await dialog.findByRole("button", { name: IMPORT_ANOTHER_PROMPT }),
    );

    await user.upload(fileInput(), [promptFile("standup.md")]);

    await dialog.findByRole("checkbox", { name: "standup" });
    expect(categoryOf(dialog, "standup")).toHaveTextContent("No category");
  });

  it("starts another import without the refused category add of the one before", async () => {
    stubServer({ add: async () => new Response(null, { status: 500 }) });
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [promptFile("standup.md")]);
    await user.click(categoryOf(dialog, "standup"));
    await user.type(
      screen.getByRole("combobox", { name: "Search categories" }),
      "Rituals",
    );
    await user.click(
      screen.getByRole("option", { name: "Add category Rituals" }),
    );
    await user.pointer({
      keys: "[MouseLeft]",
      target: document.documentElement,
    });
    await dialog.findByText(CATEGORY_NOT_ADDED.label);
    await user.click(dialog.getByRole("button", { name: "Import prompt" }));
    await user.click(
      await dialog.findByRole("button", { name: IMPORT_ANOTHER_PROMPT }),
    );

    await user.upload(fileInput(), [promptFile("standup.md")]);

    await dialog.findByRole("checkbox", { name: "standup" });
    expect(dialog.queryByText(CATEGORY_NOT_ADDED.label)).toBeNull();
  });

  it("shows no category menu on a row that cannot be imported", async () => {
    stubServer({});
    const user = userEvent.setup();
    const dialog = await openWithFiles(user, [
      promptFile("standup.md", "Docs"),
      new File(["Welcome $ARGUMENTS.\n"], "onboarding.md"),
    ]);

    expect(categoryOf(dialog, "standup")).toBeInTheDocument();
    expect(
      dialog.queryByRole("button", { name: "Set category for onboarding" }),
    ).not.toBeInTheDocument();
  });
});
