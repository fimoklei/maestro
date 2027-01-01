import type {
  ChooseFolderError,
  HarnessState,
  SkillFolderOutcome,
  SkillFolderScan,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  describedWords,
  expectDescription,
  jsonResponse,
  noCategories,
  noRunningProposeRun,
  renderAtUrl,
  shownWords,
} from "../test-utils";
import { findBandImport, RELEASED } from "./harness-flow-fixture";
import { HarnessView } from "./harness-view";
import { IMPORT_ANOTHER_SKILL, skillFolderProblem } from "./import-skills-copy";

const FOLDER = "/home/me/.claude/skills";

const SCAN = {
  folderBlocker: null,
  folder: FOLDER,
  folders: [
    {
      entry: "code-review",
      name: "code-review",
      refusal: null,
      replaces: false,
      category: null,
      ownChange: false,
    },
    {
      entry: "notes-helper",
      name: "notes-helper",
      refusal: "empty-description",
      replaces: false,
      category: null,
      ownChange: false,
    },
    {
      entry: "review",
      name: "review",
      refusal: null,
      replaces: true,
      category: null,
      ownChange: false,
    },
    {
      entry: "tdd",
      name: "tdd",
      refusal: null,
      replaces: false,
      category: null,
      ownChange: false,
    },
  ],
} satisfies SkillFolderScan;

// The harness read, the folder chooser, the scan and the import.
function stubServer(options: {
  picked?: string;
  chooserFails?: boolean;
  scan?: SkillFolderScan;
  outcomes?: SkillFolderOutcome[];
  harness?: HarnessState;
}) {
  const imports: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const running = noRunningProposeRun(input);
      if (running !== null) return running;
      const categories = noCategories(input);
      if (categories !== null) return categories;
      if (url === "/api/folder-chooser") {
        if (options.chooserFails && init?.method === "POST") {
          return jsonResponse(
            { error: "chooser-failed" } satisfies { error: ChooseFolderError },
            500,
          );
        }
        return jsonResponse(
          init?.method === "POST"
            ? { path: options.picked ?? FOLDER }
            : { available: true },
        );
      }
      if (url === "/api/harness/import/skills/check") {
        return jsonResponse(options.scan ?? SCAN);
      }
      if (url === "/api/harness/import/skills") {
        imports.push(JSON.parse(String(init?.body)));
        return jsonResponse({ outcomes: options.outcomes ?? [] });
      }
      return jsonResponse(options.harness ?? RELEASED);
    }),
  );
  return { imports };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openImportSkills(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await findBandImport());
  await user.click(
    await screen.findByRole("menuitem", { name: "Import skills" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Import skills" });
  await user.click(within(dialog).getByRole("button", { name: "Browse" }));
  await within(dialog).findByRole("checkbox", { name: "code-review" });
  return dialog;
}

describe("Harness import of several skills", () => {
  it("opens empty again after Cancel, with no folder or list left", async () => {
    stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const first = await openImportSkills(user);
    await user.click(
      within(first).getByRole("checkbox", { name: "code-review" }),
    );
    await user.click(within(first).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(await findBandImport());
    await user.click(
      await screen.findByRole("menuitem", { name: "Import skills" }),
    );
    const again = await screen.findByRole("dialog", { name: "Import skills" });
    expect(within(again).getByLabelText("Folder path")).toHaveValue("");
    expect(within(again).queryAllByRole("checkbox")).toEqual([]);
  });

  it("lists the folders inside the chosen one, with what cannot be imported apart", async () => {
    stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");

    const dialog = await openImportSkills(user);

    const ready = within(dialog).getByRole("group", {
      name: "Can be imported · 2",
    });
    expect(
      within(ready).getByRole("checkbox", { name: "code-review" }),
    ).toBeChecked();
    expect(within(ready).getByRole("checkbox", { name: "tdd" })).toBeChecked();
    const refused = within(dialog).getByRole("group", {
      name: "✕ Can't be imported · 1",
    });
    const broken = within(refused).getByRole("checkbox", {
      name: "notes-helper",
    });
    expect(broken).toHaveAttribute("aria-disabled", "true");
    expectDescription(
      broken,
      describedWords(skillFolderProblem("empty-description")),
    );
    expect(
      within(dialog).getByRole("button", { name: "Import 2 skills" }),
    ).toBeInTheDocument();
  });

  it("lists a folder the Harness holds apart, unchecked, naming the skill it replaces", async () => {
    stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");

    const dialog = await openImportSkills(user);

    const held = within(dialog).getByRole("group", {
      name: "⚠ Already in the Harness · 1",
    });
    const review = within(held).getByRole("checkbox", { name: "review" });
    expect(review).not.toBeChecked();
    expect(review).not.toHaveAttribute("aria-disabled");
    expectDescription(review, "Replaces the one in the Harness");
  });

  it("lists a held skill holding an own change in its own group, unchecked, and replaces it once ticked", async () => {
    const { imports } = stubServer({
      scan: {
        ...SCAN,
        folders: SCAN.folders.map((folder) =>
          folder.entry === "review" ? { ...folder, ownChange: true } : folder,
        ),
      },
      outcomes: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
        },
        { entry: "review", name: "review", refusal: null, replaces: true },
      ],
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportSkills(user);

    const owned = within(dialog).getByRole("group", {
      name: "⚠ Replaces a change not yet proposed · 1",
    });
    const review = within(owned).getByRole("checkbox", { name: "review" });
    expect(review).not.toBeChecked();
    expectDescription(review, "Replaces your change under Pending proposal");
    expect(
      within(dialog).queryByRole("group", { name: /Already in the Harness/ }),
    ).toBeNull();

    await user.click(within(dialog).getByRole("checkbox", { name: "tdd" }));
    await user.click(review);
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 skills" }),
    );

    await waitFor(() =>
      expect(imports).toEqual([
        {
          source: FOLDER,
          entries: [
            { entry: "code-review", replace: false, replaceOwnChange: false },
            { entry: "review", replace: true, replaceOwnChange: true },
          ],
        },
      ]),
    );
  });

  it("replaces a held skill only once its folder is ticked, and reports it as Edit", async () => {
    const { imports } = stubServer({
      outcomes: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
        },
        { entry: "review", name: "review", refusal: null, replaces: true },
      ],
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportSkills(user);

    await user.click(within(dialog).getByRole("checkbox", { name: "tdd" }));
    await user.click(within(dialog).getByRole("checkbox", { name: "review" }));
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 skills" }),
    );

    await within(dialog).findByText(
      "Imported 2 of 2 skills. On the Harness screen, check them under Pending proposal, then select Propose changes.",
    );
    expect(imports).toEqual([
      {
        source: FOLDER,
        entries: [
          { entry: "code-review", replace: false, replaceOwnChange: false },
          { entry: "review", replace: true, replaceOwnChange: false },
        ],
      },
    ]);
    const landed = within(dialog).getByRole("region", { name: "Imported · 2" });
    expect(within(landed).getByText("Edit")).toBeInTheDocument();
    expect(within(landed).getByText("Addition")).toBeInTheDocument();
  });

  it("imports the ticked folders and reports what landed and what was refused", async () => {
    const { imports } = stubServer({
      outcomes: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
        },
        {
          entry: "tdd",
          name: "tdd",
          refusal: "source-changed",
          replaces: false,
        },
      ],
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportSkills(user);

    await user.click(within(dialog).getByRole("checkbox", { name: "tdd" }));
    expect(
      within(dialog).getByRole("button", { name: "Import skill" }),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("checkbox", { name: "tdd" }));
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 skills" }),
    );

    await within(dialog).findByText(
      "Imported 1 of 2 skills. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(imports).toEqual([
      {
        source: FOLDER,
        entries: [
          { entry: "code-review", replace: false, replaceOwnChange: false },
          { entry: "tdd", replace: false, replaceOwnChange: false },
        ],
      },
    ]);
    const failed = within(dialog).getByRole("region", {
      name: "Not imported · 1",
    });
    expect(within(failed).getByText("tdd")).toBeInTheDocument();
    expect(within(failed).getByRole("listitem")).toHaveTextContent(
      `tdd✕${shownWords(skillFolderProblem("source-changed"))}`,
    );
    const landed = within(dialog).getByRole("region", { name: "Imported · 1" });
    expect(within(landed).getByText("code-review")).toBeInTheDocument();
    // The footer's Close, after the header's.
    const close = within(dialog)
      .getAllByRole("button", { name: "Close" })
      .at(-1);
    if (close === undefined) throw new Error("No Close in the footer.");
    await user.click(close);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("starts another import from the Report, with nothing left of the first", async () => {
    const { imports } = stubServer({
      outcomes: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
        },
      ],
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportSkills(user);
    await user.click(within(dialog).getByRole("checkbox", { name: "tdd" }));
    await user.click(
      within(dialog).getByRole("button", { name: "Import skill" }),
    );

    await user.click(
      await within(dialog).findByRole("button", { name: IMPORT_ANOTHER_SKILL }),
    );

    const folder = within(dialog).getByLabelText("Folder path");
    expect(folder).toHaveValue("");
    expect(folder).toHaveFocus();
    expect(within(dialog).queryAllByRole("checkbox")).toEqual([]);
    expect(
      within(dialog).queryByRole("region", { name: "Imported · 1" }),
    ).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Browse" }));
    expect(
      await within(dialog).findByRole("checkbox", { name: "tdd" }),
    ).toBeChecked();
    await user.click(
      within(dialog).getByRole("checkbox", { name: "code-review" }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Import skill" }),
    );
    await waitFor(() => expect(imports).toHaveLength(2));
    expect(imports[1]).toEqual({
      source: FOLDER,
      entries: [{ entry: "tdd", replace: false, replaceOwnChange: false }],
    });
  });

  it("drops a folder chooser failure from the next import", async () => {
    stubServer({
      chooserFails: true,
      outcomes: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: "source-changed",
          replaces: false,
        },
      ],
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    await user.click(await findBandImport());
    await user.click(
      await screen.findByRole("menuitem", { name: "Import skills" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Import skills" });
    await user.click(
      await within(dialog).findByRole("button", { name: "Browse" }),
    );
    await within(dialog).findByRole("alert");
    await user.type(within(dialog).getByLabelText("Folder path"), FOLDER);
    await user.tab();
    await user.click(
      await within(dialog).findByRole("button", { name: "Import 2 skills" }),
    );

    await user.click(
      await within(dialog).findByRole("button", { name: IMPORT_ANOTHER_SKILL }),
    );

    expect(within(dialog).getByLabelText("Folder path")).toHaveValue("");
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("states a refused folder the same way in the list and in the Report", async () => {
    stubServer({
      outcomes: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
        },
        {
          entry: "tdd",
          name: "tdd",
          refusal: "empty-description",
          replaces: false,
        },
      ],
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportSkills(user);
    const problem = shownWords(skillFolderProblem("empty-description"));

    const refused = within(dialog).getByRole("group", {
      name: "✕ Can't be imported · 1",
    });
    expect(within(refused).getByRole("listitem")).toHaveTextContent(
      `notes-helper✕${problem}`,
    );
    expect(within(dialog).queryByRole("alert")).toBeNull();
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 skills" }),
    );

    const failed = await within(dialog).findByRole("region", {
      name: "Not imported · 1",
    });
    expect(within(failed).getByRole("listitem")).toHaveTextContent(
      `tdd✕${problem}`,
    );
    expect(within(dialog).queryByRole("alert")).toBeNull();
  });

  it("states one cause that stopped every folder in one bar, with names only below it", async () => {
    stubServer({
      outcomes: ["code-review", "tdd"].map((name) => ({
        entry: name,
        name,
        refusal: "copy-failed",
        replaces: false,
      })),
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportSkills(user);
    await user.click(
      within(dialog).getByRole("button", { name: "Import 2 skills" }),
    );

    const failed = await within(dialog).findByRole("region", {
      name: "Not imported · 2",
    });
    const problem = shownWords(skillFolderProblem("copy-failed"));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(problem);
    expect(
      within(failed)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual(["code-review", "tdd"]);
  });

  it("states the empty Folder path on submit, and lists a typed folder on the next", async () => {
    stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    await user.click(await findBandImport());
    await user.click(
      await screen.findByRole("menuitem", { name: "Import skills" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Import skills" });

    await user.click(
      within(dialog).getByRole("button", { name: "Import skills" }),
    );
    expect(
      within(dialog).getByText(
        "Enter the absolute path of the folder that contains your skills.",
      ),
    ).toBeInTheDocument();

    await user.type(
      within(dialog).getByRole("textbox", { name: "Folder path" }),
      FOLDER,
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Import skills" }),
    );
    expect(
      await within(dialog).findByRole("checkbox", { name: "tdd" }),
    ).toBeChecked();
  });

  it("blocks the import while nothing is ticked", async () => {
    const { imports } = stubServer({});
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    const dialog = await openImportSkills(user);

    await user.click(
      within(dialog).getByRole("checkbox", { name: "code-review" }),
    );
    await user.click(within(dialog).getByRole("checkbox", { name: "tdd" }));
    const confirm = within(dialog).getByRole("button", {
      name: "Import skills",
    });
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    await user.click(confirm);
    expect(imports).toEqual([]);
  });

  it("lists one chosen skill folder as one checked row, imports it from the folder around it, and reports it", async () => {
    const { imports } = stubServer({
      picked: `${FOLDER}/tdd`,
      scan: {
        folderBlocker: null,
        folder: FOLDER,
        folders: [
          {
            entry: "tdd",
            name: "tdd",
            refusal: null,
            replaces: false,
            category: null,
            ownChange: false,
          },
        ],
      },
      outcomes: [{ entry: "tdd", name: "tdd", refusal: null, replaces: false }],
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    await user.click(await findBandImport());
    await user.click(
      await screen.findByRole("menuitem", { name: "Import skills" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Import skills" });
    await user.click(within(dialog).getByRole("button", { name: "Browse" }));

    expect(
      await within(dialog).findByRole("checkbox", { name: "tdd" }),
    ).toBeChecked();
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(1);
    await user.click(
      within(dialog).getByRole("button", { name: "Import skill" }),
    );

    await within(dialog).findByText(
      "Imported 1 of 1 skill. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(imports).toEqual([
      {
        source: FOLDER,
        entries: [{ entry: "tdd", replace: false, replaceOwnChange: false }],
      },
    ]);
    const landed = within(dialog).getByRole("region", { name: "Imported · 1" });
    expect(within(landed).getByText("tdd")).toBeInTheDocument();
  });

  it("states why the chosen folder itself cannot be read, and lists nothing", async () => {
    stubServer({
      scan: { folderBlocker: "outside-root", folder: null, folders: [] },
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    await user.click(await findBandImport());
    await user.click(
      await screen.findByRole("menuitem", { name: "Import skills" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Import skills" });

    await user.click(within(dialog).getByRole("button", { name: "Browse" }));

    expect(
      await within(dialog).findByText("Folder out of reach"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Choose a folder inside your home folder."),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("states why a held skill cannot be replaced from its folder", async () => {
    stubServer({
      scan: {
        folderBlocker: null,
        folder: FOLDER,
        folders: [
          {
            entry: "code-review",
            name: "code-review",
            refusal: null,
            replaces: false,
            category: null,
            ownChange: false,
          },
          {
            entry: "review",
            name: "review",
            refusal: "replaces-own-change",
            replaces: true,
            category: null,
            ownChange: false,
          },
        ],
      },
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");

    const dialog = await openImportSkills(user);

    const refused = within(dialog).getByRole("group", {
      name: "✕ Can't be imported · 1",
    });
    const review = within(refused).getByRole("checkbox", { name: "review" });
    expect(review).toHaveAttribute("aria-disabled", "true");
    expectDescription(
      review,
      describedWords(skillFolderProblem("replaces-own-change")),
    );
  });

  it("asks for a skill folder, or a folder of skill folders, and says so when the folder is neither", async () => {
    stubServer({
      scan: { folderBlocker: null, folder: FOLDER, folders: [] },
    });
    const user = userEvent.setup();
    renderAtUrl(<HarnessView written={null} />, "/harness");
    await user.click(await findBandImport());
    await user.click(
      await screen.findByRole("menuitem", { name: "Import skills" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Import skills" });
    expectDescription(
      within(dialog).getByRole("textbox", { name: "Folder path" }),
      "Choose a skill folder, or a folder of skill folders.",
    );

    await user.click(within(dialog).getByRole("button", { name: "Browse" }));

    expect(
      await within(dialog).findByText("No skills in this folder"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "A skill folder holds a SKILL.md. Choose a skill folder, or a folder of skill folders.",
      ),
    ).toBeInTheDocument();
  });
});
