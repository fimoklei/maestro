import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localEditsProblem } from "../harness/import-notice-copy";
import type {
  ImportAnswer,
  ImportCheckAnswer,
  RepoDeployState,
} from "../server-answer-test-helpers";
import {
  describedWords,
  expectTooltipCause,
  sentence,
  shownWords,
} from "../test-utils";
import {
  findRow,
  importRoutes,
  landed,
  openPane,
  registered,
  renderDeployState,
  stubServer,
} from "./deploy-state-test-helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

const REPO = "/Users/me/project";
const ROW = "…/me/project";
const TARGET = { kind: "repo", repoPath: REPO };

const edited = (...names: string[]): RepoDeployState => ({
  primitives: names.map((name) => ({
    type: "skill",
    name,
    version: "v0.3.5",
    copy: "local-edits",
  })),
  skipped: [],
});

// The check answers `skills`; the run answers `run`, and every body sent is kept.
function stubImport(
  names: string[],
  run: (names: string[]) => ImportAnswer | Promise<ImportAnswer>,
  check: () => ImportCheckAnswer | Promise<ImportCheckAnswer> = () => ({
    body: { skills: names.map((name) => ({ name, refusal: null })) },
  }),
) {
  const { sent, other } = importRoutes(check, run);
  stubServer(() => ({
    repos: registered(REPO),
    repo: { [REPO]: { body: edited(...names) } },
    other,
  }));
  return sent;
}

async function openDialog() {
  const pane = await openPane(ROW);
  await userEvent.click(
    within(pane).getByRole("button", { name: "Import local edits" }),
  );
  return screen.findByRole("dialog", {
    name: `Import local edits from ${ROW}`,
  });
}

describe("Deploy-state — Import local edits on a repository", () => {
  it("leads the row's menu with Import local edits", async () => {
    stubImport(["tdd"], landed);
    renderDeployState();

    await userEvent.click(
      within(await findRow(ROW)).getByRole("button", {
        name: `Actions for ${ROW}`,
      }),
    );
    const items = await screen.findAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Import local edits",
      "Deploy skill",
    ]);
  });

  it("states the check while it runs", async () => {
    stubImport(["tdd"], landed, () => new Promise<never>(() => {}));
    renderDeployState();

    const dialog = await openDialog();

    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Import skills" }),
      "Checking for local edits…",
    );
  });

  it("lists every eligible skill checked, and the confirm follows the checks", async () => {
    stubImport(["code-review", "tdd"], landed);
    renderDeployState();

    const dialog = await openDialog();
    const group = await within(dialog).findByRole("group", {
      name: "Can be imported · 2",
    });
    const boxes = within(group).getAllByRole("checkbox");
    expect(boxes.map((box) => (box as HTMLInputElement).checked)).toEqual([
      true,
      true,
    ]);
    expect(boxes[0]).toHaveFocus();
    expect(
      within(dialog).getByRole("button", { name: "Import 2 skills" }),
    ).toBeInTheDocument();

    await userEvent.click(within(group).getByRole("checkbox", { name: "tdd" }));
    expect(
      within(dialog).getByRole("button", { name: "Import skill" }),
    ).toBeInTheDocument();

    await userEvent.click(
      within(group).getByRole("checkbox", { name: "code-review" }),
    );
    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Import skills" }),
      "Check at least one skill.",
    );
  });

  it("ignores a click outside once a check has changed", async () => {
    stubImport(["code-review", "tdd"], landed);
    renderDeployState();

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("checkbox", { name: "tdd" }),
    );
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);

    expect(dialog).toBeInTheDocument();
  });

  it("imports the checked skills and opens the one that landed on the Harness screen", async () => {
    const sent = stubImport(["code-review", "tdd"], landed);
    renderDeployState();

    const dialog = await openDialog();
    const group = await within(dialog).findByRole("group", {
      name: "Can be imported · 2",
    });
    await userEvent.click(within(group).getByRole("checkbox", { name: "tdd" }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Import skill" }),
    );

    expect(
      await screen.findByText("harness view code-review"),
    ).toBeInTheDocument();
    expect(sent).toEqual([
      {
        target: TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [],
      },
    ]);
  });

  it("opens no skill when several landed", async () => {
    stubImport(["code-review", "tdd"], landed);
    renderDeployState();

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Import 2 skills" }),
    );

    expect(
      await screen.findByText("harness view with no skill open"),
    ).toBeInTheDocument();
  });

  it("locks every close route while the import runs", async () => {
    stubImport(["tdd"], () => new Promise<never>(() => {}));
    renderDeployState();

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Import skill" }),
    );

    expect(
      await within(dialog).findByRole("button", { name: "Importing…" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    expect(dialog).toBeInTheDocument();
  });

  it("lists a refused skill disabled with its reason and leaves it out of the run", async () => {
    const sent = stubImport(["code-review", "tdd"], landed, () => ({
      body: {
        skills: [
          { name: "code-review", refusal: null },
          { name: "tdd", refusal: "deployed-copy" },
        ],
      },
    }));
    renderDeployState();

    const dialog = await openDialog();
    const refused = await within(dialog).findByRole("group", {
      name: "✕ Can't be imported · 1",
    });
    const box = within(refused).getByRole("checkbox", { name: "tdd" });
    expect(box).toHaveAttribute("aria-disabled", "true");
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(
      describedWords(localEditsProblem("deployed-copy")),
    );
    box.focus();
    expect(box).toHaveFocus();
    await userEvent.click(box);
    expect(box).not.toBeChecked();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Import skill" }),
    );
    await screen.findByText("harness view code-review");
    expect(sent).toEqual([
      {
        target: TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [],
      },
    ]);
  });

  it("lists a skill that undoes newer Harness changes unchecked, and sends it only once checked", async () => {
    const sent = stubImport(["code-review", "tdd"], landed, () => ({
      body: {
        skills: [
          { name: "code-review", refusal: null },
          { name: "tdd", refusal: null, undoesNewerSince: "v0.3.5" },
        ],
      },
    }));
    renderDeployState();

    const dialog = await openDialog();
    const flagged = await within(dialog).findByRole("group", {
      name: "⚠ Undoes newer Harness changes · 1",
    });
    const box = within(flagged).getByRole("checkbox", { name: "tdd" });
    expect(box).not.toBeChecked();
    // happy-dom spaces a set-apart value from the full stop in a computed
    // description, so this reads the sentence the box is described by.
    const description = document.getElementById(
      box.getAttribute("aria-describedby") ?? "",
    );
    expect(description).toHaveTextContent(/^Deployed from release v0\.3\.5\.$/);
    expect(
      within(dialog).getByRole("group", { name: "Can be imported · 1" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Import skill" }),
    ).toBeInTheDocument();

    await userEvent.click(box);
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: "Import 2 skills · 1 undoes newer changes",
      }),
    );

    await screen.findByText("harness view with no skill open");
    expect(sent).toEqual([
      {
        target: TARGET,
        names: ["code-review", "tdd"],
        undo: ["tdd"],
        replace: [],
        selected: [],
      },
    ]);
  });

  it("lists a skill over an own change unchecked in its own group, and sends it for replacing only once checked", async () => {
    const sent = stubImport(["code-review", "tdd"], landed, () => ({
      body: {
        skills: [
          { name: "code-review", refusal: null },
          { name: "tdd", refusal: null, ownChange: true },
        ],
      },
    }));
    renderDeployState();

    const dialog = await openDialog();
    const owned = await within(dialog).findByRole("group", {
      name: "⚠ Replaces a change not yet proposed · 1",
    });
    const box = within(owned).getByRole("checkbox", { name: "tdd" });
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(
      "Replaces your change under Pending proposal",
    );

    await userEvent.click(box);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Import 2 skills" }),
    );

    await screen.findByText("harness view with no skill open");
    expect(sent).toEqual([
      {
        target: TARGET,
        names: ["code-review", "tdd"],
        undo: [],
        replace: ["tdd"],
        selected: [],
      },
    ]);
  });

  it("names both risks for an own change that also undoes newer Harness changes, and sends both consents once checked", async () => {
    const sent = stubImport(["tdd"], landed, () => ({
      body: {
        skills: [
          {
            name: "tdd",
            refusal: null,
            undoesNewerSince: "v0.3.5",
            ownChange: true,
          },
        ],
      },
    }));
    renderDeployState();

    const dialog = await openDialog();
    const owned = await within(dialog).findByRole("group", {
      name: "⚠ Replaces a change not yet proposed · 1",
    });
    const box = within(owned).getByRole("checkbox", { name: "tdd" });
    const description = document.getElementById(
      box.getAttribute("aria-describedby") ?? "",
    );
    expect(description).toHaveTextContent(
      /^Replaces your change under Pending proposal\. Also undoes newer Harness changes since release v0\.3\.5\.$/,
    );

    await userEvent.click(box);
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: "Import skill · 1 undoes newer changes",
      }),
    );

    await screen.findByText("harness view tdd");
    expect(sent).toEqual([
      {
        target: TARGET,
        names: ["tdd"],
        undo: ["tdd"],
        replace: ["tdd"],
        selected: [],
      },
    ]);
  });

  it("leaves a skill over an own change out of the import while unchecked", async () => {
    const sent = stubImport(["code-review", "tdd"], landed, () => ({
      body: {
        skills: [
          { name: "code-review", refusal: null },
          { name: "tdd", refusal: null, ownChange: true },
        ],
      },
    }));
    renderDeployState();

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Import skill" }),
    );

    await screen.findByText("harness view code-review");
    expect(sent).toEqual([
      {
        target: TARGET,
        names: ["code-review"],
        undo: [],
        replace: [],
        selected: [],
      },
    ]);
  });

  it("blocks the confirm when no skill qualifies", async () => {
    stubImport(["tdd"], landed, () => ({
      body: { skills: [{ name: "tdd", refusal: "unverified" }] },
    }));
    renderDeployState();

    const dialog = await openDialog();

    expectTooltipCause(
      await within(dialog).findByRole("button", { name: "Import skills" }),
      "You can't import any of these skills.",
    );
    expect(within(dialog).getByRole("checkbox", { name: "tdd" })).toHaveFocus();
    expect(
      within(dialog).queryByRole("group", { name: /Can be imported/ }),
    ).toBeNull();
  });

  it("states no local edits when the check lists no skill", async () => {
    stubImport(["tdd"], landed, () => ({ body: { skills: [] } }));
    renderDeployState();

    const dialog = await openDialog();

    expect(await within(dialog).findByText("No local edits")).toBeVisible();
    expect(
      within(dialog).getByText(
        sentence(`No skill on ${ROW} changed after deployment.`),
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
  });

  it("states a failed check as nothing imported", async () => {
    stubImport(["tdd"], landed, () => ({
      brokenBody: { error: "internal" },
      status: 500,
    }));
    renderDeployState();

    const dialog = await openDialog();

    expect(
      await within(dialog).findByText("Local edits not checked"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Nothing was imported. Select Close, then select Import local edits again.",
      ),
    ).toBeInTheDocument();
  });

  it("stays open with a Report naming each refused skill's reason", async () => {
    stubImport(["code-review", "tdd"], () => ({
      body: {
        outcomes: [
          { name: "code-review", refusal: null },
          { name: "tdd", refusal: "replaces-own-change" },
        ],
      },
    }));
    renderDeployState();

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Import 2 skills" }),
    );

    const refused = await within(dialog).findByRole("region", {
      name: "Not imported · 1",
    });
    expect(
      within(refused)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([`tdd✕${shownWords(localEditsProblem("replaces-own-change"))}`]);
    const imported = within(dialog).getByRole("region", {
      name: "Imported · 1",
    });
    expect(within(imported).getByText("code-review")).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription(
      "Imported 1 of 2 skills. On the Harness screen, check it under Pending proposal, then select Propose changes.",
    );
    expect(
      within(dialog)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(expect.arrayContaining(["Close"]));
    expect(
      within(dialog).queryByRole("button", { name: /^Import/ }),
    ).toBeNull();
    expect(screen.queryByText(sentence("Imported code-review."))).toBeNull();
    expect(screen.queryByText(/^Harness view/i)).toBeNull();
  });

  it("states an unanswered run as possibly landed", async () => {
    stubImport(["tdd"], () => Promise.reject(new TypeError("fetch failed")));
    renderDeployState();

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Import skill" }),
    );

    expect(
      await within(dialog).findByText("Import not confirmed"),
    ).toBeInTheDocument();
  });

  it("states a held Harness lock and imports nothing", async () => {
    stubImport(["tdd"], () => ({
      body: { error: "import-in-progress" },
      status: 409,
    }));
    renderDeployState();

    const dialog = await openDialog();
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Import skill" }),
    );

    expect(await within(dialog).findByText("Harness busy")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Wait for that change to finish, then select Import local edits again.",
      ),
    ).toBeInTheDocument();
  });
});
