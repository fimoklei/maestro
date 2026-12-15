import type { UpdatePreview } from "@maestro/core";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectDescription, expectTooltipCause, sentence } from "../test-utils";
import { UpdateTargetDialog } from "./update-target-dialog";

const row = (name: string) => ({
  name,
  url: `https://github.com/acme/harness/tree/v0.3.4/.apm/skills/${name}`,
});

const PREVIEW: UpdatePreview = {
  release: "v0.3.2",
  chosenRelease: "v0.3.4",
  counts: { changed: 2, removed: 1, unchanged: 3 },
  addedByThisDeploy: [],
  changed: [row("tdd"), row("jobs")],
  removed: ["review"],
  unchanged: ["grill", "brief", "worktree"],
  newInRelease: [row("wizard")],
  localEdits: { discard: [], unverified: [] },
  selection: {
    current: ["tdd", "jobs", "review", "grill", "brief", "worktree"],
    desired: ["tdd", "jobs", "grill", "brief", "worktree"],
  },
  copyReceipt: null,
  token: "a".repeat(64),
};

const preview = (patch: Partial<UpdatePreview> = {}): UpdatePreview => ({
  ...PREVIEW,
  ...patch,
});

function show(patch: Partial<UpdatePreview> = {}, onConfirm = vi.fn()) {
  render(
    <UpdateTargetDialog
      targetName="harness"
      folders={null}
      preview={preview(patch)}
      blocked={false}
      isLoading={false}
      error={null}
      onCancel={vi.fn()}
      onConfirm={onConfirm}
    />,
  );
  return onConfirm;
}

const confirmButton = () =>
  screen.getByRole("button", { name: "Update target" });

const CLAUDE_FOLDER = {
  path: "~/.claude/skills",
  tool: "claude",
  detected: true,
} as const;
const CODEX_FOLDER = {
  path: "~/.agents/skills",
  tool: "codex",
  detected: true,
} as const;

function showGlobal(
  patch: Partial<UpdatePreview> = {},
  folders: readonly {
    path: string;
    tool: "claude" | "codex";
    detected: boolean;
  }[] = [CLAUDE_FOLDER, CODEX_FOLDER],
) {
  render(
    <UpdateTargetDialog
      targetName="Global"
      folders={folders}
      preview={preview(patch)}
      blocked={false}
      isLoading={false}
      error={null}
      onCancel={vi.fn()}
      onConfirm={vi.fn()}
    />,
  );
}

const bandRows = () =>
  within(screen.getAllByRole("list")[0] as HTMLElement).getAllByRole(
    "listitem",
  );
const rowOf = (name: string) =>
  bandRows().find(
    (item) => within(item).queryByText(name, { exact: true }) !== null,
  ) as HTMLElement;
const follows = (a: Node, b: Node) =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

const AT_RISK = {
  localEdits: {
    discard: [{ name: "tdd", tool: "codex" }],
    unverified: [{ name: "jobs", tool: "claude" }],
  },
  copyReceipt: "b".repeat(64),
} satisfies Partial<UpdatePreview>;

describe("UpdateTargetDialog on Global", () => {
  it("titles the dialog Update Global and names the folders it writes", () => {
    showGlobal();

    expectDescription(
      screen.getByRole("dialog", { name: "Update Global" }),
      "Updates 2 skills and removes 1, from release v0.3.2 to v0.3.4. Writes to ~/.claude/skills and ~/.agents/skills.",
    );
    expect(screen.queryByRole("group", { name: "Writes to" })).toBeNull();
  });

  it("names the tool of a folder Global does not write as not detected", () => {
    showGlobal({}, [CLAUDE_FOLDER, { ...CODEX_FOLDER, detected: false }]);

    expectDescription(
      screen.getByRole("dialog"),
      "Updates 2 skills and removes 1, from release v0.3.2 to v0.3.4. Writes to ~/.claude/skills only, because Codex isn't detected.",
    );
  });

  it("nests each consent under its skill, named by its folder, unchecked", () => {
    showGlobal(AT_RISK);

    const discard = within(rowOf("tdd")).getByRole("checkbox", {
      name: "Discard local edits in ~/.agents/skills",
    });
    const overwrite = within(rowOf("jobs")).getByRole("checkbox", {
      name: "Overwrite unverified copy in ~/.claude/skills",
    });
    expect(discard).not.toBeChecked();
    expect(overwrite).not.toBeChecked();
    expect(within(rowOf("tdd")).getByText("~/.agents/skills")).toHaveAttribute(
      "translate",
      "no",
    );
    expect(within(rowOf("jobs")).getByText("~/.claude/skills")).toHaveAttribute(
      "translate",
      "no",
    );
    expectDescription(discard, "Replaces the edits with release v0.3.4.");
    expectDescription(overwrite, "Maestro couldn't verify this copy.");
    expect(screen.queryByRole("heading", { name: "Local edits" })).toBeNull();
    expect(screen.queryByText(/Codex|Claude Code/)).toBeNull();
  });
});

describe("UpdateTargetDialog on a repository", () => {
  it("states the change and the release, and names no folder", () => {
    show();

    expectDescription(
      screen.getByRole("dialog", { name: "Update harness" }),
      "Updates 2 skills and removes 1, from release v0.3.2 to v0.3.4.",
    );
    expect(screen.queryByText(/Writes to/)).toBeNull();
  });

  it("names a consent by its tool, or by what it does alone", () => {
    show({
      localEdits: {
        discard: [{ name: "tdd", tool: "codex" }],
        unverified: [{ name: "jobs", tool: null }],
      },
      copyReceipt: "b".repeat(64),
    });

    expect(
      within(rowOf("tdd")).getByRole("checkbox", {
        name: "Discard local edits in Codex",
      }),
    ).toBeInTheDocument();
    expect(
      within(rowOf("jobs")).getByRole("checkbox", {
        name: "Overwrite unverified copy",
      }),
    ).toBeInTheDocument();
    expect(within(rowOf("tdd")).queryByText("Codex")).toBeNull();
  });
});

describe("UpdateTargetDialog", () => {
  it("names the act in its confirm", () => {
    show();

    expect(confirmButton()).toBeTruthy();
  });

  it("counts one skill in the singular, and states the release move where nothing changes", () => {
    show({ counts: { changed: 1, removed: 0, unchanged: 0 } });
    expectDescription(
      screen.getByRole("dialog"),
      "Updates 1 skill, from release v0.3.2 to v0.3.4.",
    );
    cleanup();

    show({ counts: { changed: 0, removed: 0, unchanged: 5 } });
    expectDescription(
      screen.getByRole("dialog"),
      "Moves from release v0.3.2 to v0.3.4.",
    );
  });

  it("sets only the versions in mono", () => {
    show();

    const move = screen.getByText(
      sentence(/from release v0\.3\.2 to v0\.3\.4\./),
    );
    expect(move).not.toHaveClass("font-mono");
    expect(within(move).getByText("v0.3.4")).toHaveClass("font-mono");
  });

  it("lists each skill the update touches as one row with its change badge", () => {
    show({ addedByThisDeploy: [row("brief")] });

    expect(bandRows().map((item) => item.textContent)).toStrictEqual([
      "briefAdded by this deploy",
      "tddChanged",
      "jobsChanged",
      "reviewRemoved by this release",
    ]);
  });

  it("lifts an unchanged skill with a consent into the list", () => {
    show({
      localEdits: { discard: [{ name: "grill", tool: null }], unverified: [] },
      copyReceipt: "b".repeat(64),
    });

    expect(within(rowOf("grill")).getByText("Unchanged")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Unchanged · 2" }),
    ).toBeInTheDocument();
  });

  it("folds Unchanged and New in this release below the list, then the closing sentence", () => {
    show({
      localEdits: { discard: [{ name: "tdd", tool: null }], unverified: [] },
      copyReceipt: "b".repeat(64),
    });

    const folds = [
      screen.getByRole("button", { name: "Unchanged · 3" }),
      screen.getByRole("button", { name: "New in this release · 1" }),
    ];
    expect(
      folds.map((fold) => fold.getAttribute("aria-expanded")),
    ).toStrictEqual(["false", "false"]);
    const keep = screen.getByText(
      "To keep the edits instead, cancel this update and select Import local edits.",
    );
    expect(follows(rowOf("review"), folds[0] as Node)).toBe(true);
    expect(follows(folds[1] as Node, keep)).toBe(true);
  });

  it("links a changed and a new skill to its folder at the chosen release", async () => {
    show();
    await userEvent.click(
      screen.getByRole("button", { name: "New in this release · 1" }),
    );

    expect(
      screen
        .getByRole("link", { name: "View tdd on GitHub" })
        .getAttribute("href"),
    ).toBe("https://github.com/acme/harness/tree/v0.3.4/.apm/skills/tdd");
    expect(
      screen
        .getByRole("link", { name: "View wizard on GitHub" })
        .getAttribute("href"),
    ).toBe("https://github.com/acme/harness/tree/v0.3.4/.apm/skills/wizard");
    // GitHub's mark carries the link; the name is plain text (#1181).
    expect(screen.queryByRole("link", { name: "tdd" })).toBeNull();
  });

  it("names a skill with no readable origin without a link", () => {
    show({ changed: [{ name: "tdd", url: null }] });

    expect(
      screen.queryByRole("link", { name: "View tdd on GitHub" }),
    ).toBeNull();
    expect(screen.getByText("tdd")).toBeTruthy();
  });

  it("offers no checkbox under New in this release", () => {
    show();

    const section = screen
      .getByRole("button", { name: "New in this release · 1" })
      .closest("h3") as HTMLElement;
    expect(within(section).queryByRole("checkbox")).toBeNull();
    expect(within(section).getByText("not added")).toBeTruthy();
  });

  it("leaves the selected skills to the list, never a second list", () => {
    show();

    expect(screen.queryByText(/^Selected skills after/)).toBeNull();
  });

  it("states the target becoming Empty when the release removes every skill", () => {
    show({
      counts: { changed: 0, removed: 1, unchanged: 0 },
      changed: [],
      unchanged: [],
      removed: ["review"],
      selection: { current: ["review"], desired: [] },
    });

    expectDescription(
      screen.getByRole("dialog"),
      "Removes 1 skill, from release v0.3.2 to v0.3.4. The target will become Empty.",
    );
  });

  it("badges a release that touches nothing selected and still offers the confirm", () => {
    show({
      counts: { changed: 0, removed: 0, unchanged: 3 },
      changed: [],
      removed: [],
    });

    const badge = screen.getByText("No content changes");
    expect(badge).toHaveTextContent(/^No content changes$/);
    expect(confirmButton()).not.toHaveAttribute("aria-disabled");
  });

  it("badges nothing where the release changes something", () => {
    show();

    expect(screen.queryByText("No content changes")).toBeNull();
  });

  it("holds the confirm until every local-edits and unverified consent is given", async () => {
    const user = userEvent.setup();
    const onConfirm = show({
      localEdits: {
        discard: [{ name: "tdd", tool: null }],
        unverified: [{ name: "jobs", tool: null }],
      },
      copyReceipt: "b".repeat(64),
    });

    const held = () => screen.getByRole("button", { name: "Update target" });
    expectTooltipCause(held(), "Check every box.");
    await user.click(held());
    expect(onConfirm).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("checkbox", { name: "Discard local edits" }),
    );
    expect(held()).toHaveAttribute("aria-disabled", "true");
    await user.click(
      screen.getByRole("checkbox", { name: "Overwrite unverified copy" }),
    );
    expect(confirmButton()).not.toHaveAttribute("aria-disabled");

    await user.click(confirmButton());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("ignores a click outside once a consent is checked", async () => {
    const onCancel = vi.fn();
    render(
      <UpdateTargetDialog
        targetName="harness"
        folders={null}
        preview={preview({
          localEdits: {
            discard: [{ name: "tdd", tool: null }],
            unverified: [],
          },
          copyReceipt: "b".repeat(64),
        })}
        blocked={false}
        isLoading={false}
        error={null}
        onCancel={onCancel}
        onConfirm={vi.fn()}
      />,
    );

    await userEvent.click(
      screen.getByRole("checkbox", { name: "Discard local edits" }),
    );
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);

    expect(onCancel).not.toHaveBeenCalled();
  });

  it("sets the skills it lists in Geist, never mono", () => {
    show();

    for (const name of ["tdd", "review"]) {
      expect(screen.getByText(name, { exact: true })).toHaveClass("font-ui");
    }
  });

  it("names what is loading while the preview is read", () => {
    render(
      <UpdateTargetDialog
        targetName="harness"
        folders={null}
        preview={null}
        blocked={false}
        isLoading={true}
        error={null}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByText("Loading the update preview…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Update target" })).toBeNull();
  });

  it("blocks the confirm with its cause when the Harness names no origin", () => {
    render(
      <UpdateTargetDialog
        targetName="harness"
        folders={null}
        preview={null}
        isLoading={false}
        blocked
        error={{
          label: "No GitHub origin",
          message: "Point your clone's origin at its GitHub repository.",
        }}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expectTooltipCause(
      screen.getByRole("button", { name: "Update target" }),
      /^No GitHub origin/,
    );
  });
});

describe("UpdateTargetDialog outcome", () => {
  const reportGroup = (label: string) =>
    screen
      .getByRole("heading", { level: 3, name: new RegExp(`^${label}`) })
      .closest("section") as HTMLElement;

  const showOutcome = (
    outcome: {
      name: string;
      tool: "claude" | "codex" | null;
      state:
        | "written"
        | "removed"
        | "not-updated"
        | "not-removed"
        | "not-confirmed";
    }[],
    props: {
      incomplete?: boolean;
      onRetry?: () => void;
      isRunning?: boolean;
    } = {},
  ) =>
    render(
      <UpdateTargetDialog
        targetName="harness"
        folders={null}
        preview={preview()}
        blocked={false}
        isLoading={false}
        error={null}
        outcome={{ kind: "skills", rows: outcome }}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
        {...props}
      />,
    );

  // #1776: an unchanged skill is never listed as updated.
  it("keeps the preview's groups, Unchanged folded, and drops the plan around them", () => {
    showOutcome([
      { name: "tdd", tool: null, state: "written" },
      { name: "grill", tool: null, state: "written" },
      { name: "review", tool: null, state: "removed" },
    ]);

    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Changed · 2", "Removed by this release · 1", "Unchanged · 3"]);
    expect(within(reportGroup("Changed")).getByText("jobs")).toBeVisible();
    expect(
      within(reportGroup("Removed by this release")).getByText("review"),
    ).toBeVisible();
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "Updated to v0.3.4.",
    );
    expect(screen.queryByText("Updated")).toBeNull();
    expect(screen.queryByText(/New in this release/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Update target" })).toBeNull();
  });

  it("lists a skill the update added under Deployed", () => {
    render(
      <UpdateTargetDialog
        targetName="harness"
        folders={null}
        preview={preview({ addedByThisDeploy: [row("wizard")] })}
        blocked={false}
        isLoading={false}
        error={null}
        outcome={{ kind: "skills", rows: [] }}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(within(reportGroup("Deployed")).getByText("wizard")).toBeVisible();
  });

  it("states a failed skill once, under Failed and not under Changed", () => {
    showOutcome([
      { name: "tdd", tool: null, state: "not-updated" },
      { name: "jobs", tool: null, state: "written" },
    ]);

    expect(within(reportGroup("Failed")).getByText("tdd")).toBeVisible();
    expect(within(reportGroup("Changed")).queryByText("tdd")).toBeNull();
    expect(within(reportGroup("Changed")).getByText("jobs")).toBeVisible();
  });

  it("names the tool of a failing row where the tools disagree", () => {
    showOutcome([
      { name: "grill", tool: "claude", state: "written" },
      { name: "grill", tool: "codex", state: "not-updated" },
    ]);

    const failed = within(reportGroup("Failed"));
    expect(failed.getByText("grill in Codex")).toBeInTheDocument();
    expect(
      failed.getByText(
        sentence(
          "Still at v0.3.2. Check the target on the Deploy-state screen, then select Update target again.",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("offers Retry update on a partial landing", async () => {
    const onRetry = vi.fn();
    showOutcome([{ name: "grill", tool: null, state: "not-updated" }], {
      incomplete: true,
      onRetry,
    });

    expect(screen.getByText("Update incomplete")).toBeInTheDocument();
    expect(
      within(reportGroup("Failed")).getByText(
        sentence("Still at v0.3.2. Retry the update to run it again."),
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry update" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("describes ✕ by Retry update's busy label while the retry runs", () => {
    showOutcome([{ name: "grill", tool: null, state: "not-updated" }], {
      incomplete: true,
      isRunning: true,
    });

    expectTooltipCause(
      // The header ✕ comes first; the leave control is the last Close.
      screen.getAllByRole("button", { name: "Close" })[0] as HTMLElement,
      "Updating…",
    );
  });

  it("names the confirm by its busy word while the update is running", () => {
    render(
      <UpdateTargetDialog
        targetName="harness"
        folders={null}
        preview={preview()}
        blocked={false}
        isLoading={false}
        error={null}
        isRunning
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Updating…" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});
