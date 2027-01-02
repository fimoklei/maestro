import type {
  HarnessState,
  ImportPromptCheck,
  ImportPromptsAnswer,
  PromptImportDraft,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  describedWords,
  expectTooltipCause,
  htmlElement,
  jsonResponse,
  noCategories,
  noRunningProposeRun,
  renderAtUrl,
  shownWords,
} from "../test-utils";
import {
  chooseFilesSource,
  findBandImport,
  RELEASED,
} from "./harness-flow-fixture";
import { HarnessView } from "./harness-view";
import {
  IMPORT_ANOTHER_PROMPT,
  promptFileProblem,
} from "./import-prompts-copy";

const HARNESS: HarnessState = {
  ...RELEASED,
  freshness: { outcome: "fetched", lastFetchedAt: "2026-08-03T11:56:00.000Z" },
};

function stubServer(options: {
  /** Names the Harness already holds. */
  taken?: readonly string[];
  answer?: (prompts: PromptImportDraft[]) => unknown;
  status?: number;
}) {
  const imports: { prompts: PromptImportDraft[] }[] = [];
  let harnessReads = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const running = noRunningProposeRun(input);
      if (running !== null) return running;
      const categories = noCategories(input);
      if (categories !== null) return categories;
      if (url === "/api/harness/prompt/check") {
        const { name } = JSON.parse(String(init?.body)) as { name: string };
        return jsonResponse({
          mode: options.taken?.includes(name) ? "update" : "add",
          nameBlocker: null,
        } satisfies ImportPromptCheck);
      }
      if (url === "/api/harness/prompts/import") {
        const body = JSON.parse(String(init?.body)) as {
          prompts: PromptImportDraft[];
        };
        imports.push(body);
        return jsonResponse(
          options.answer?.(body.prompts) ??
            ({
              outcomes: body.prompts.map(({ name, replace }) => ({
                name,
                imported: true,
                mode: replace ? "update" : "add",
              })),
            } satisfies ImportPromptsAnswer),
          options.status,
        );
      }
      harnessReads += 1;
      return jsonResponse(HARNESS);
    }),
  );
  return { imports, harnessReads: () => harnessReads };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const promptFile = (description: string, text: string) =>
  `---\ndescription: ${description}\n---\n${text}`;

const RELEASE_NOTES = new File(
  [promptFile("Draft the release notes", "Draft the notes for $ARGUMENTS.\n")],
  "release-notes.md",
);
const STANDUP = new File(
  [promptFile("Run the standup", "List what changed since yesterday.\n")],
  "standup-notes.txt",
);
const COMMIT_TIPS = new File(
  [promptFile("Commit tips", "Write the subject in the imperative.\n")],
  "commit-tips.md",
);
const NO_DESCRIPTION = new File(["Welcome $ARGUMENTS.\n"], "onboarding.md");
// No name, no description and no text: the name is the one reason shown.
const BROKEN_EVERYWHERE = new File(["---\ndescription: \n---\n"], "_.md");
const NOT_TEXT = new File([new Uint8Array([0x52, 0xff, 0xfe])], "pairing.md");

async function openImportPrompts(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await findBandImport());
  await user.click(
    await screen.findByRole("menuitem", { name: "Import prompts" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Import prompts" });
  await chooseFilesSource(user, dialog);
  return dialog;
}

// The source switch has a Choose files segment too; it carries aria-pressed.
function chooseFilesButton(dialog: HTMLElement) {
  const button = within(dialog)
    .getAllByRole("button", { name: "Choose files" })
    .find((each) => !each.hasAttribute("aria-pressed"));
  if (button === undefined) throw new Error("no Choose files button");
  return button;
}

// The browser's file input sits hidden behind Choose files; it has no role.
async function chooseFiles(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  files: File[],
) {
  const input = dialog.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error("no file input");
  expect(input).toHaveAttribute("multiple");
  expect(input).toHaveAttribute("accept", ".md,.txt");
  await user.click(chooseFilesButton(dialog));
  await user.upload(input, files);
}

const group = (dialog: HTMLElement, legend: RegExp) =>
  within(dialog).getByRole("group", { name: legend });

describe("Harness import prompts flow", () => {
  it.each([
    ["Enter", "{Enter}"],
    ["Space", " "],
    ["Down Arrow", "{ArrowDown}"],
  ])("opens the Import menu with %s on its first item", async (_, key) => {
    stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");

    const trigger = await findBandImport();
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    htmlElement(trigger).focus();
    await user.keyboard(key);

    const items = await screen.findAllByRole("menuitem");
    await waitFor(() => expect(items[0]).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    expect(items[1]).toHaveFocus();
  });

  it("starts another import on Choose files, with the first files gone", async () => {
    const { imports } = stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);
    await chooseFiles(user, dialog, [RELEASE_NOTES]);
    await user.click(
      within(dialog).getByRole("button", { name: "Import prompt" }),
    );

    await user.click(
      await within(dialog).findByRole("button", {
        name: IMPORT_ANOTHER_PROMPT,
      }),
    );

    expect(
      within(
        within(dialog).getByRole("group", { name: "Prompt source" }),
      ).getByRole("button", { name: "Choose files" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(dialog).queryAllByRole("checkbox")).toEqual([]);

    await chooseFiles(user, dialog, [STANDUP]);
    await user.click(
      within(dialog).getByRole("button", { name: "Import prompt" }),
    );
    await waitFor(() => expect(imports).toHaveLength(2));
    expect(imports[1]?.prompts.map(({ name }) => name)).toEqual([
      "standup-notes",
    ]);
  });

  it("imports the chosen files in one call and reports each", async () => {
    const server = stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);

    await chooseFiles(user, dialog, [RELEASE_NOTES, STANDUP]);
    const ready = group(dialog, /Can be imported · 2/);
    expect(
      within(ready).getByRole("checkbox", { name: "release-notes" }),
    ).toBeChecked();
    expect(
      within(ready).getByRole("checkbox", { name: "standup-notes" }),
    ).toBeChecked();
    const reads = server.harnessReads();
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 prompts" }),
    );

    expect(
      await within(dialog).findByText(
        "Imported 2 of 2 prompts. On the Harness screen, check them under Pending proposal, then select Propose changes.",
      ),
    ).toBeVisible();
    expect(server.imports).toEqual([
      {
        prompts: [
          {
            name: "release-notes",
            frontmatter: "description: Draft the release notes",
            description: "Draft the release notes",
            text: "Draft the notes for $ARGUMENTS.\n",
            example: "",
            replace: false,
          },
          {
            name: "standup-notes",
            frontmatter: "description: Run the standup",
            description: "Run the standup",
            text: "List what changed since yesterday.\n",
            example: "",
            replace: false,
          },
        ],
      },
    ]);
    const imported = within(dialog).getByRole("region", {
      name: "Imported · 2",
    });
    expect(within(imported).getByText("release-notes")).toBeVisible();
    expect(within(imported).getAllByText("Addition")).toHaveLength(2);
    // The rows land under Pending proposal: the Harness is read again.
    await waitFor(() => expect(server.harnessReads()).toBeGreaterThan(reads));
    await user.click(
      within(dialog).getAllByRole("button", { name: "Close" }).at(-1) ?? dialog,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("imports one chosen file as the file holds it, CRLF and example included, and shows the Report", async () => {
    const server = stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);

    await chooseFiles(user, dialog, [
      new File(
        [
          "---\r\ndescription: Review\r\nexample: |\r\n  Review #12.\r\n---\r\nRead the diff.\r\nBe brief.\r\n",
        ],
        "review-pr.md",
      ),
    ]);
    await user.click(
      within(dialog).getByRole("button", { name: "Import prompt" }),
    );

    await within(dialog).findByText(
      "Imported 1 of 1 prompt. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(server.imports[0]?.prompts).toMatchObject([
      {
        name: "review-pr",
        description: "Review",
        text: "Read the diff.\r\nBe brief.\r\n",
        example: "Review #12.\n",
      },
    ]);
  });

  it("lists each file that cannot be imported with one reason", async () => {
    const server = stubServer({ taken: ["commit-tips"] });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);

    await chooseFiles(user, dialog, [
      RELEASE_NOTES,
      COMMIT_TIPS,
      NO_DESCRIPTION,
      BROKEN_EVERYWHERE,
      NOT_TEXT,
    ]);

    const refused = await waitFor(() => group(dialog, /Can't be imported · 3/));
    const reason = (name: string) => {
      const box = within(refused).getByRole("checkbox", { name });
      expect(box).toHaveAttribute("aria-disabled", "true");
      return box;
    };
    expect(reason("onboarding")).toHaveAccessibleDescription(
      describedWords(promptFileProblem("empty-description")),
    );
    expect(reason("_.md")).toHaveAccessibleDescription(
      describedWords(promptFileProblem("empty-name")),
    );
    expect(reason("pairing")).toHaveAccessibleDescription(
      describedWords(promptFileProblem("not-text")),
    );
    expect(group(dialog, /Can be imported · 1/)).toBeVisible();

    await user.click(
      within(dialog).getByRole("button", { name: "Import prompt" }),
    );
    await within(dialog).findByText(
      "Imported 1 of 1 prompt. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(server.imports[0]?.prompts.map(({ name }) => name)).toEqual([
      "release-notes",
    ]);
  });

  it("lists a file whose prompt the Harness holds apart, unchecked, naming the prompt it replaces", async () => {
    stubServer({ taken: ["commit-tips"] });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);

    await chooseFiles(user, dialog, [RELEASE_NOTES, COMMIT_TIPS]);

    const held = await waitFor(() =>
      group(dialog, /^⚠ Already in the Harness · 1$/),
    );
    const box = within(held).getByRole("checkbox", { name: "commit-tips" });
    expect(box).not.toBeChecked();
    expect(box).not.toHaveAttribute("aria-disabled");
    expect(box).toHaveAccessibleDescription("Replaces the one in the Harness");
    expect(
      within(dialog).getByRole("button", { name: "Import prompt" }),
    ).toBeVisible();
  });

  it("replaces a held prompt only once its file is ticked, and reports it as Edit", async () => {
    const server = stubServer({ taken: ["commit-tips"] });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);
    await chooseFiles(user, dialog, [RELEASE_NOTES, COMMIT_TIPS]);
    await waitFor(() => group(dialog, /Already in the Harness · 1/));

    await user.click(
      within(dialog).getByRole("checkbox", { name: "commit-tips" }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 prompts" }),
    );

    await within(dialog).findByText(
      "Imported 2 of 2 prompts. On the Harness screen, check them under Pending proposal, then select Propose changes.",
    );
    expect(
      server.imports[0]?.prompts.map(({ name, replace }) => [name, replace]),
    ).toEqual([
      ["release-notes", false],
      ["commit-tips", true],
    ]);
    const imported = within(dialog).getByRole("region", {
      name: "Imported · 2",
    });
    expect(within(imported).getByText("Edit")).toBeVisible();
    expect(within(imported).getByText("Addition")).toBeVisible();
  });

  it("sends only the checked files", async () => {
    const server = stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);
    await chooseFiles(user, dialog, [RELEASE_NOTES, STANDUP]);

    await user.click(
      within(dialog).getByRole("checkbox", { name: "standup-notes" }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Import prompt" }),
    );

    await within(dialog).findByText(
      "Imported 1 of 1 prompt. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(server.imports[0]?.prompts.map(({ name }) => name)).toEqual([
      "release-notes",
    ]);
  });

  it("opens empty again after Cancel, with no chosen file left", async () => {
    stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const first = await openImportPrompts(user);
    await chooseFiles(user, first, [RELEASE_NOTES, STANDUP]);
    await user.click(
      within(first).getByRole("checkbox", { name: "standup-notes" }),
    );
    await user.click(within(first).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const again = await openImportPrompts(user);
    expect(within(again).queryAllByRole("checkbox")).toEqual([]);
  });

  it("describes Choose files by its visible label alone", async () => {
    stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);

    expect(chooseFilesButton(dialog)).toHaveAccessibleDescription(
      "Prompt files",
    );
  });

  it("blocks the import until a file is chosen and checked", async () => {
    stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);

    await expectTooltipCause(
      within(dialog).getByRole("button", { name: "Import prompts" }),
      "Choose files.",
    );
    await chooseFiles(user, dialog, [RELEASE_NOTES]);
    await user.click(
      within(dialog).getByRole("checkbox", { name: "release-notes" }),
    );
    await expectTooltipCause(
      within(dialog).getByRole("button", { name: "Import prompts" }),
      "Check at least one prompt.",
    );
  });

  it("reports a file the import refused, beside the ones it wrote", async () => {
    stubServer({
      answer: (prompts) =>
        ({
          outcomes: prompts.map(({ name }) =>
            name === "standup-notes"
              ? { name, imported: false, refusal: "prompt-taken" }
              : { name, imported: true, mode: "add" },
          ),
        }) satisfies ImportPromptsAnswer,
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);
    await chooseFiles(user, dialog, [RELEASE_NOTES, STANDUP]);

    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 prompts" }),
    );

    await within(dialog).findByText(
      "Imported 1 of 2 prompts. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    const failed = within(dialog).getByRole("region", {
      name: "Not imported · 1",
    });
    expect(within(failed).getByText("standup-notes")).toBeVisible();
    expect(within(failed).getByRole("listitem")).toHaveTextContent(
      `standup-notes✕${shownWords(promptFileProblem("prompt-taken"))}`,
    );
    expect(
      within(dialog).getByRole("button", { name: IMPORT_ANOTHER_PROMPT }),
    ).toBeVisible();
  });

  it("states a refused file the same way in the list and in the Report", async () => {
    stubServer({
      answer: (prompts) =>
        ({
          outcomes: prompts.map(({ name }) =>
            name === "standup-notes"
              ? { name, imported: false, refusal: "empty-description" }
              : { name, imported: true, mode: "add" },
          ),
        }) satisfies ImportPromptsAnswer,
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);
    await chooseFiles(user, dialog, [RELEASE_NOTES, STANDUP, NO_DESCRIPTION]);
    const problem = shownWords(promptFileProblem("empty-description"));

    expect(
      within(group(dialog, /Can't be imported · 1/)).getByRole("listitem"),
    ).toHaveTextContent(`onboarding✕${problem}`);
    expect(within(dialog).queryByRole("alert")).toBeNull();
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 prompts" }),
    );

    const failed = await within(dialog).findByRole("region", {
      name: "Not imported · 1",
    });
    expect(within(failed).getByRole("listitem")).toHaveTextContent(
      `standup-notes✕${problem}`,
    );
    expect(within(dialog).queryByRole("alert")).toBeNull();
  });

  it("states one cause that stopped every file in one bar, with names only below it", async () => {
    stubServer({
      answer: (prompts) =>
        ({
          outcomes: prompts.map(({ name }) => ({
            name,
            imported: false,
            refusal: "write-failed",
          })),
        }) satisfies ImportPromptsAnswer,
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);
    await chooseFiles(user, dialog, [RELEASE_NOTES, STANDUP]);
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 prompts" }),
    );

    const failed = await within(dialog).findByRole("region", {
      name: "Not imported · 2",
    });
    const problem = shownWords(promptFileProblem("write-failed"));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(problem);
    expect(
      within(failed)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual(["release-notes", "standup-notes"]);
  });

  it("keeps the files when the whole batch is refused", async () => {
    stubServer({
      status: 409,
      answer: () => ({ error: "import-in-progress" }),
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);
    await chooseFiles(user, dialog, [RELEASE_NOTES]);

    await user.click(
      within(dialog).getByRole("button", { name: "Import prompt" }),
    );

    expect(await within(dialog).findByText("Harness busy")).toBeVisible();
    expect(
      within(dialog).getByRole("checkbox", { name: "release-notes" }),
    ).toBeChecked();
  });

  it("reads the Harness again when the answer breaks, since some files may have landed", async () => {
    const server = stubServer({ status: 500, answer: () => ({}) });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportPrompts(user);
    await chooseFiles(user, dialog, [RELEASE_NOTES]);
    const reads = server.harnessReads();

    await user.click(
      within(dialog).getByRole("button", { name: "Import prompt" }),
    );

    await waitFor(() => expect(server.harnessReads()).toBeGreaterThan(reads));
  });
});
