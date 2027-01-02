import type { DeployedPrimitive, PendingOperation } from "@maestro/core";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  DriftCheck,
  RepoDeployState,
} from "../server-answer-test-helpers";
import {
  hoverOpen,
  jsonResponse,
  openFootMenu,
  sentence,
  shownCard,
} from "../test-utils";
import { formerFolderNote, notWrittenNote } from "./deploy-state-copy";
import {
  cellsOf,
  factValue,
  findRow,
  globalAnswer,
  grid,
  openPane,
  RECENT,
  registered,
  renderDeployState,
  stubServer,
} from "./deploy-state-test-helpers";

// A target's detail pane on Deploy-state (#993, #1043).

afterEach(() => {
  vi.unstubAllGlobals();
});

const REPO = "/Users/me/project";
const LABEL = "…/me/project";

const skill = (
  name: string,
  version = "v0.3.2",
  copy?: DeployedPrimitive["copy"],
): DeployedPrimitive => ({
  type: "skill",
  name,
  version,
  ...(copy ? { copy } : {}),
});

const BEHIND = {
  release: "v0.3.2",
  latestRelease: "v0.3.4",
  changed: 2,
  changedSkills: ["tdd", "grill"],
  selection: ["tdd", "grill"],
  selected: 5,
  comparedAt: RECENT(),
};

// The value alone: a control beside it is not part of the fact.
const fact = (pane: HTMLElement, label: string) => {
  const value = factValue(pane, label)?.cloneNode(true) as
    | HTMLElement
    | undefined;
  for (const control of value?.querySelectorAll("button") ?? []) {
    control.remove();
  }
  return value?.textContent ?? null;
};

// Found by its ⋯, where every item but the primary sits (#1744).
const footOf = (pane: HTMLElement) =>
  within(pane)
    .getByRole("button", { name: `Actions for ${LABEL}` })
    .closest("div") as HTMLElement;

const footLabels = (pane: HTMLElement) =>
  within(footOf(pane))
    .getAllByRole("button")
    .map((button) => button.textContent);

// #1813: no control sits beside the Latest release fact.
const latestReleaseControl = (pane: HTMLElement) =>
  within(factValue(pane, "Latest release") as HTMLElement).queryByRole(
    "button",
  );

const repoWith = (
  body: Partial<RepoDeployState>,
  drift: DriftCheck = { behind: [] },
) =>
  stubServer(() => ({
    repos: registered(REPO),
    repo: {
      [REPO]: { body: { primitives: [skill("tdd")], skipped: [], ...body } },
    },
    drift: { [REPO]: { body: drift } },
  }));

describe("Deploy-state pane — facts", () => {
  it("opens from a row, naming the target, its target type, path and releases", async () => {
    repoWith({ releaseHead: BEHIND });
    renderDeployState();

    const pane = await openPane(LABEL);

    expect(
      within(pane).getByRole("heading", { level: 2, name: LABEL }),
    ).toBeInTheDocument();
    expect(fact(pane, "Target")).toBe("Repository");
    expect(fact(pane, "Folder path")).toBe(REPO);
    expect(fact(pane, "Release")).toBe("v0.3.2");
    expect(fact(pane, "Latest release")).toBe("v0.3.4");
    expect(fact(pane, "Changed")).toBe("2 of 5 skills");
    expect(fact(pane, "Compared")).toBe("Read just now");
    // #1272: the facts state the release; no sentence repeats them.
    expect(
      within(pane).queryByText(/New release available/),
    ).not.toBeInTheDocument();
  });

  // #1182: the value is the link, so its name starts with the tag.
  it("links a repository's Release fact to its release page on GitHub", async () => {
    const url = "https://github.com/acme/harness/releases/tag/v0.3.2";
    repoWith({ releaseHead: BEHIND, releaseGitHub: { kind: "link", url } });
    renderDeployState();
    const pane = await openPane(LABEL);

    const link = within(pane).getByRole("link", { name: "v0.3.2 on GitHub" });
    expect(link).toHaveAttribute("href", url);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).not.toHaveAttribute("tabindex");
    expect(fact(pane, "Release")).toBe("v0.3.2");
  });

  it("links the Latest release fact to that release's page on GitHub", async () => {
    const url = "https://github.com/acme/harness/releases/tag/v0.3.4";
    repoWith({
      releaseHead: BEHIND,
      latestReleaseGitHub: { kind: "link", url },
    });
    renderDeployState();
    const pane = await openPane(LABEL);

    expect(
      within(pane).getByRole("link", { name: "v0.3.4 on GitHub" }),
    ).toHaveAttribute("href", url);
  });

  it("links Global's Release fact to its release page on GitHub", async () => {
    const url = "https://github.com/acme/harness/releases/tag/v0.3.2";
    stubServer(() => ({
      global: {
        body: globalAnswer(
          { claude: [skill("tdd")] },
          { releaseHead: BEHIND, releaseGitHub: { kind: "link", url } },
        ),
      },
    }));
    renderDeployState();
    const pane = await openPane("Global");

    expect(
      within(pane).getByRole("link", { name: "v0.3.2 on GitHub" }),
    ).toHaveAttribute("href", url);
  });

  it("keeps the Release fact plain text where its page is unknown or absent", async () => {
    repoWith({ releaseHead: BEHIND, releaseGitHub: { kind: "unknown" } });
    renderDeployState();
    const pane = await openPane(LABEL);

    expect(fact(pane, "Release")).toBe("v0.3.2");
    expect(
      within(pane).queryByRole("link", { name: /on GitHub$/ }),
    ).not.toBeInTheDocument();
  });

  it("shows the whole Path when its value is hovered", async () => {
    repoWith({ releaseHead: BEHIND });
    renderDeployState();
    const pane = await openPane(LABEL);

    await hoverOpen(within(pane).getByText(REPO));

    expect(
      await screen.findByRole("tooltip", { hidden: true }),
    ).toHaveTextContent(REPO);
  });

  it("ticks the Compared fact while the pane stays open", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fetchMock = repoWith({ releaseHead: BEHIND });
      renderDeployState();
      const pane = await openPane(LABEL);
      expect(fact(pane, "Compared")).toBe("Read just now");
      const reads = fetchMock.mock.calls.length;

      await act(() => vi.advanceTimersByTimeAsync(2 * 60_000));

      expect(fact(pane, "Compared")).toBe("Read 2 min ago");
      expect(fetchMock.mock.calls.length).toBe(reads);
    } finally {
      vi.useRealTimers();
    }
  });

  // #1454: one screen never dates two readings at once.
  it("dates the Compared fact and band 2 by the same, oldest reading", async () => {
    const threeMinutesAgo = new Date(Date.now() - 3 * 60_000).toISOString();
    repoWith({ releaseHead: { ...BEHIND, comparedAt: threeMinutesAgo } });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(fact(pane, "Compared")).toBe("Read 3 min ago");
    expect(
      new Set(screen.getAllByText(/^Read /).map((line) => line.textContent)),
    ).toEqual(new Set(["Read 3 min ago"]));
  });

  it("dates the Compared fact by the oldest reading on the screen", async () => {
    const twoMinutesAgo = new Date(Date.now() - 2 * 60_000).toISOString();
    stubServer(() => ({
      repos: registered(REPO, "/Users/me/other"),
      repo: {
        [REPO]: {
          body: {
            primitives: [skill("tdd")],
            skipped: [],
            releaseHead: BEHIND,
          },
        },
        "/Users/me/other": {
          body: {
            primitives: [skill("tdd")],
            skipped: [],
            releaseHead: { ...BEHIND, comparedAt: twoMinutesAgo },
          },
        },
      },
    }));
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(fact(pane, "Compared")).toBe("Read 2 min ago");
  });

  it("states every fact as one label/value row, in the order the pane reads", async () => {
    repoWith({ releaseHead: BEHIND, extraFiles: 2 });
    renderDeployState();

    const pane = await openPane(LABEL);
    const list = within(pane).getByText("Target").closest("dl");
    expect(list).toHaveClass("grid-cols-[auto_1fr]");
    expect(
      [...(list?.querySelectorAll("dt") ?? [])].map((dt) => dt.textContent),
    ).toEqual([
      "Target",
      "Folder path",
      "Release",
      "Latest release",
      "Changed",
      "Compared",
      "Extra files",
    ]);
  });

  it("still states a release that changes nothing selected", async () => {
    repoWith({ releaseHead: { ...BEHIND, changed: 0, changedSkills: [] } });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(fact(pane, "Latest release")).toBe("v0.3.4");
    expect(fact(pane, "Changed")).toBe("0 of 5 skills");
  });

  it("carries the read time alone on the latest release", async () => {
    repoWith({
      releaseHead: {
        ...BEHIND,
        release: "v0.3.4",
        changed: 0,
        changedSkills: [],
      },
    });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(fact(pane, "Compared")).toBe("Read just now");
    expect(fact(pane, "Latest release")).toBeNull();
    expect(fact(pane, "Changed")).toBeNull();
  });

  it("names both releases and the last read time when the changes could not be read", async () => {
    repoWith({
      releaseHead: {
        ...BEHIND,
        changed: null,
        changedSkills: undefined,
        comparedAt: new Date(Date.now() - 30 * 60_000).toISOString(),
      },
    });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(fact(pane, "Release")).toBe("v0.3.2");
    expect(fact(pane, "Latest release")).toBe("v0.3.4");
    expect(fact(pane, "Changed")).toBe("Couldn't be read");
    expect(fact(pane, "Compared")).toBe("Read 30 min ago");
  });

  it("states no release for a target that follows no single release", async () => {
    repoWith({});
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(fact(pane, "Release")).toBeNull();
    expect(fact(pane, "Compared")).toBeNull();
    expect(within(pane).getByText("v0.3.2")).toBeInTheDocument();
  });

  it("reads the tags and the way out on a target pinned per skill, in lines, not a notice", async () => {
    repoWith({
      primitives: [skill("tdd", "v0.3.1"), skill("jobs", "v0.3.0")],
      pinnedPerSkill: [
        { release: "v0.3.1", skills: 1 },
        { release: "v0.3.0", skills: 1 },
      ],
    });
    renderDeployState();

    const pane = await openPane(LABEL);
    const tags = within(pane).getByText(
      sentence("1 skill at v0.3.1, 1 at v0.3.0."),
    );
    const way = within(pane).getByText(
      "Release not adopted. Select Remove skill for each, then select Deploy skill.",
    );
    expect(tags.closest("p")).toBe(way.closest("p"));
    expect(within(pane).queryByRole("status")).not.toBeInTheDocument();
    expect(
      within(pane).queryByRole("button", { name: /^Update target/ }),
    ).not.toBeInTheDocument();
  });

  it("says nothing about pins a target on one release does not hold", async () => {
    repoWith({});
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(within(grid()).queryByText("Pinned per skill")).toBeNull();
    expect(
      within(pane).queryByText(
        "Release not adopted. Select Remove skill for each, then select Deploy skill.",
      ),
    ).not.toBeInTheDocument();
  });

  it("keeps every line the Status hover card drops (#1394)", async () => {
    repoWith(
      {
        primitives: [skill("tdd", "v0.3.2", "local-edits"), skill("grill")],
        skipped: [
          {
            reason: "unmanageable-skill",
            virtualPath: "skills/jobs",
            packageType: "hybrid",
          },
        ],
        releaseHead: BEHIND,
      },
      {
        behind: [
          {
            name: "grill",
            current: "v0.3.2",
            latest: "v0.3.4",
            reading: "behind",
          },
        ],
      },
    );
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(
      within(pane).getByText(
        sentence(
          "1 skill has changes that aren't in the latest release: tdd. Updating replaces them, so import them into the Harness first to keep them.",
        ),
      ),
    ).toBeInTheDocument();
    expect(
      within(pane).getByText(
        sentence(
          "skills/jobs is deployed as hybrid, not as a skill. Fix the skill in the Harness. Select Create a release on the Harness screen, then deploy again.",
        ),
      ),
    ).toBeInTheDocument();
    expect(fact(pane, "Latest release")).toBe("v0.3.4");
    expect(fact(pane, "Changed")).toBe("2 of 5 skills");
    expect(fact(pane, "Compared")).toMatch(/^Read /);
    expect(
      await within(pane).findByRole("img", { name: "Behind" }),
    ).toBeInTheDocument();
    expect(
      (await openFootMenu(pane, LABEL)).getByRole("menuitem", {
        name: "Update target",
      }),
    ).toBeInTheDocument();
  });

  it("counts the deployed files that belong to no selected skill", async () => {
    repoWith({ extraFiles: 2 });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(fact(pane, "Extra files")).toBe("2 files");
  });

  it("names the other origin a global target holds, keeping Deploy skill", async () => {
    stubServer(() => ({
      global: {
        body: globalAnswer({ claude: [] }, { otherOrigins: ["acme/harness"] }),
      },
    }));
    renderDeployState();

    const pane = await openPane("Global");
    expect(
      within(pane).getByText(
        sentence(
          "Holds skills, hooks and MCP servers deployed from acme/harness.",
        ),
      ),
    ).toBeInTheDocument();
    const menu = await openFootMenu(pane, "Global");
    expect(
      menu.getByRole("menuitem", { name: "Deploy skill" }),
    ).toBeInTheDocument();
  });

  // #1454: an unknown reading is a badge and a paragraph, never a failure notice.
  it("states a repository's failed read in its pane paragraph, under its Unknown badge", async () => {
    stubServer(() => ({
      repos: registered(REPO),
      repo: { [REPO]: { status: 422, body: { error: "malformed" } } },
    }));
    renderDeployState();

    await findRow(LABEL);
    await waitFor(() => expect(cellsOf(LABEL)[1]).toBe("Unknown"));
    const pane = await openPane(LABEL);
    expect(
      within(pane).getByText(
        "Couldn't read this repository's deploy-state. Select Re-read Deploy-state to read it again.",
      ),
    ).toBeInTheDocument();
    expect(within(pane).queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Re-read Deploy-state" }),
    ).not.toBeNull();
  });

  it("pages through the targets as the table shows them", async () => {
    stubServer(() => ({
      repos: registered(REPO),
      global: { body: globalAnswer({ claude: [] }) },
    }));
    renderDeployState();
    await findRow(LABEL);

    const pane = await openPane("Global");
    expect(within(pane).getByText("1 of 2")).toBeInTheDocument();

    await userEvent.keyboard("{ArrowDown}");
    expect(
      await screen.findByRole("complementary", { name: `${LABEL} detail` }),
    ).toBeInTheDocument();
  });
});

describe("Deploy-state pane — Global folders", () => {
  it("lists each folder Global writes, its word, and which tools read it", async () => {
    stubServer(() => ({
      global: {
        body: globalAnswer({
          claude: [skill("tdd")],
          codex: [skill("tdd", "v0.3.2", "local-edits")],
        }),
      },
    }));
    renderDeployState();
    const pane = await openPane("Global");

    const folders = within(pane).getByRole("list", { name: "Global folders" });
    expect(
      within(folders)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "✓Up to date~/.claude/skillsRead by Claude Code, Cursor and OpenCode",
      "⚠Local edits~/.agents/skillsRead by Codex, Copilot CLI, Cursor, Gemini CLI and others · 1 with local edits",
    ]);
    expect(fact(pane, "Folder path") ?? null).toBeNull();
  });

  it("counts the skills a newly detected tool's folder lacks on its row, not in the paragraph", async () => {
    const answer = globalAnswer({
      claude: [skill("code-review"), skill("tdd")],
      codex: [],
    });
    const [claude, agents] = answer.folders;
    stubServer(() => ({
      global: {
        body: {
          ...answer,
          folders: [claude, { ...agents, missing: ["code-review", "tdd"] }],
        },
      },
    }));
    renderDeployState();
    const pane = await openPane("Global");

    expect(within(pane).queryByText(/missing in/)).toBeNull();
    const folders = within(pane).getByRole("list", { name: "Global folders" });
    expect(within(folders).getByText("Skills missing")).toBeInTheDocument();
    expect(within(folders).getByText(/· 2 missing$/)).toBeInTheDocument();
    expect(cellsOf("Global")[1]).toBe("Skills missing");
  });

  it("marks a lagging folder Not updated on its row, not in the paragraph", async () => {
    const answer = globalAnswer(
      {
        claude: [skill("code-review", "v2.0.0"), skill("tdd", "v2.0.0")],
        codex: [skill("code-review", "v2.0.0"), skill("tdd", "v2.0.0")],
      },
      {
        releaseHead: {
          ...BEHIND,
          release: "v2.0.0",
          latestRelease: "v2.0.0",
          changed: 0,
          changedSkills: [],
        },
      },
    );
    const [claude, agents] = answer.folders;
    stubServer(() => ({
      global: {
        body: {
          ...answer,
          folders: [
            claude,
            {
              ...agents,
              notUpdated: {
                targetRelease: "v2.0.0",
                copies: [
                  {
                    name: "code-review",
                    stillAt: "v1.0.0",
                  },
                  { name: "tdd", stillAt: "v1.0.0" },
                ],
              },
            },
          ],
        },
      },
    }));
    renderDeployState();
    const pane = await openPane("Global");

    expect(within(pane).queryByText(/still at/)).toBeNull();
    const folders = within(pane).getByRole("list", { name: "Global folders" });
    expect(within(folders).getByText("Not updated")).toBeInTheDocument();
    expect(within(folders).getByText(/· 2 not updated$/)).toBeInTheDocument();
  });

  it("tells which tool loads the copies an undetected tool's folder holds", async () => {
    const answer = globalAnswer({
      claude: [skill("code-review"), skill("tdd")],
    });
    const [claude, agents] = answer.folders;
    stubServer(() => ({
      global: {
        body: {
          ...answer,
          folders: [
            claude,
            {
              ...agents,
              strayCopies: [
                { name: "code-review", atRelease: false },
                { name: "tdd", atRelease: true },
              ],
            },
          ],
        },
      },
    }));
    renderDeployState();
    const pane = await openPane("Global");

    expect(
      within(pane).getByText(
        sentence(
          "Global doesn't update code-review and tdd in ~/.agents/skills. OpenCode loads these copies instead of the ones in ~/.claude/skills. To load the current release, delete them from ~/.agents/skills yourself.",
        ),
      ),
    ).toBeInTheDocument();
    expect(within(pane).queryByText(/differs from/)).toBeNull();
  });

  it("lists each folder Global does not write with its note, a former Claude Code folder too", async () => {
    const answer = globalAnswer({ claude: [skill("tdd")] });
    const [claude, agents] = answer.folders;
    stubServer(() => ({
      global: {
        body: {
          ...answer,
          folders: [
            { ...claude, path: "~/.claude-work/skills" },
            agents,
            { ...claude, detected: false, former: true },
          ],
        },
      },
    }));
    renderDeployState();
    const pane = await openPane("Global");

    const folders = within(pane).getByRole("list", { name: "Global folders" });
    expect(
      within(folders)
        .getAllByRole("listitem")
        .slice(1)
        .map((item) => item.textContent),
    ).toEqual([
      `~/.agents/skills${notWrittenNote("Codex")}`,
      `~/.claude/skills${formerFolderNote(1)}`,
    ]);
    expect(grid()).toHaveTextContent("~/.claude-work/skills");
    expect(grid()).not.toHaveTextContent("~/.claude/skills");
  });
});

describe("Deploy-state pane — Deployed skills", () => {
  it("lists each deployed skill with its version and one mark", async () => {
    repoWith(
      {
        primitives: [
          skill("tdd", "v0.3.2", "local-edits"),
          skill("grill", "v0.3.2", "unverified"),
          skill("jobs"),
        ],
      },
      {
        behind: [
          {
            name: "tdd",
            current: "v0.3.2",
            latest: "v0.3.4",
            reading: "behind",
          },
          {
            name: "jobs",
            current: "v0.3.2",
            latest: "v0.3.4",
            reading: "no-longer-released",
          },
        ],
      },
    );
    renderDeployState();

    const pane = await openPane(LABEL);
    await waitFor(() =>
      expect(
        within(pane)
          .getAllByRole("img")
          .map((mark) => mark.getAttribute("aria-label")),
      ).toEqual(["Local edits", "Unverified", "No longer released"]),
    );
  });

  it("reads unknown, never up to date, when the check could not run", async () => {
    repoWith({}, { ok: false });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(
      await within(pane).findByRole("img", { name: "Unknown" }),
    ).toBeInTheDocument();
    expect(within(pane).queryByRole("img", { name: "Up to date" })).toBeNull();
  });

  it("reads unverified, distinct from unknown, when the Harness could not be reached", async () => {
    repoWith({}, { ok: false, reason: "unverified" });
    renderDeployState();

    const pane = await openPane(LABEL);
    const mark = await within(pane).findByRole("img", { name: "Unverified" });
    await hoverOpen(mark);
    expect(
      within(await shownCard()).getByText("Update check didn't run."),
    ).toBeVisible();
    expect(mark).toHaveAccessibleDescription("Update check didn't run.");
  });

  it("reads unknown with its own hint when the update check timed out", async () => {
    repoWith({}, { ok: false, reason: "timed-out" });
    renderDeployState();

    const pane = await openPane(LABEL);
    const mark = await within(pane).findByRole("img", { name: "Unknown" });
    await hoverOpen(mark);
    expect(
      within(await shownCard()).getByText(
        "Update check timed out after 1 minute.",
      ),
    ).toBeVisible();
    expect(mark).toHaveAccessibleDescription(
      "Update check timed out after 1 minute.",
    );
  });

  it("offers Remove skill on a no-longer-released skill, never an update", async () => {
    repoWith(
      {},
      {
        behind: [
          {
            name: "tdd",
            current: "v0.3.2",
            latest: "v0.3.4",
            reading: "no-longer-released",
          },
        ],
      },
    );
    renderDeployState();

    const pane = await openPane(LABEL);
    await within(pane).findByRole("img", { name: "No longer released" });
    expect(within(pane).queryByText(/→/)).not.toBeInTheDocument();
    await userEvent.click(
      within(pane).getByRole("button", { name: "Actions for tdd" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Remove skill" }),
    ).toBeInTheDocument();
  });

  it("names each of two clones that share a tail in its removal as its row does (#1476)", async () => {
    const clientA = "/Users/me/clientA/repos/harness";
    const clientB = "/Users/me/clientB/repos/harness";
    const deployed = { primitives: [skill("tdd")], skipped: [] };
    stubServer(() => ({
      repos: registered(clientA, clientB),
      repo: { [clientA]: { body: deployed }, [clientB]: { body: deployed } },
      other: () =>
        jsonResponse({
          check: { scope: "repo", warning: null },
          receipt: "b".repeat(64),
        }),
    }));
    renderDeployState();

    for (const name of ["…/clientA/repos/harness", "…/clientB/repos/harness"]) {
      const pane = await openPane(name);
      await userEvent.click(
        within(pane).getByRole("button", { name: "Actions for tdd" }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Remove skill" }),
      );
      const dialog = await screen.findByRole("dialog");
      expect(within(dialog).getByText(name)).toBeInTheDocument();
      await userEvent.click(
        within(dialog).getByRole("button", { name: "Cancel" }),
      );
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    }
  });

  it("closes only the removal dialog on Escape, leaving the pane open", async () => {
    stubServer(() => ({
      repos: registered(REPO),
      repo: { [REPO]: { body: { primitives: [skill("tdd")], skipped: [] } } },
      other: () =>
        jsonResponse({
          check: { scope: "repo", warning: null },
          receipt: "b".repeat(64),
        }),
    }));
    renderDeployState();

    const pane = await openPane(LABEL);
    const trigger = within(pane).getByRole("button", {
      name: "Actions for tdd",
    });
    await userEvent.click(trigger);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove skill" }),
    );
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(pane).toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("moves focus to Deployed skills once a removed row is gone", async () => {
    let removed = false;
    stubServer(() => ({
      repos: registered(REPO),
      repo: {
        [REPO]: {
          body: { primitives: removed ? [] : [skill("tdd")], skipped: [] },
        },
      },
      other: (url) => {
        if (url === "/api/deploy/remove/preflight") {
          return jsonResponse({
            check: { scope: "repo", warning: null },
            receipt: "b".repeat(64),
          });
        }
        removed = true;
        return jsonResponse({ removed: { type: "skill", name: "tdd" } });
      },
    }));
    renderDeployState();

    const pane = await openPane(LABEL);
    await userEvent.click(
      within(pane).getByRole("button", { name: "Actions for tdd" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove skill" }),
    );
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", {
      name: "Remove skill",
    });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { level: 3, name: /Deployed skills/ }),
      ).toHaveFocus(),
    );
  });
});

describe("Deploy-state pane — an unfinished operation", () => {
  const pendingRepo = (
    pendingOperation: PendingOperation,
    primitives = [skill("tdd")],
  ) => repoWith({ primitives, releaseHead: BEHIND, pendingOperation });

  // #1454: the row never reads In sync while its pane reports the operation.
  it.each([
    ["deploy", "Deploy incomplete"],
    ["remove", "Removal incomplete"],
    ["update", "Update incomplete"],
  ] as const)(
    "reads an unfinished %s as its notice's heading, in the row and the pane",
    async (kind, heading) => {
      repoWith({
        primitives: [skill("tdd")],
        releaseHead: { ...BEHIND, latestRelease: BEHIND.release },
        pendingOperation: { kind, release: "v0.3.2", desired: ["tdd"] },
      });
      renderDeployState();

      await findRow(LABEL);
      await waitFor(() => expect(cellsOf(LABEL)[1]).toBe(heading));
      const pane = await openPane(LABEL);
      expect(
        within(within(pane).getByRole("status")).getByText(heading),
      ).toBeInTheDocument();
    },
  );

  it("states a half-landed update and offers Retry update, not another Update", async () => {
    pendingRepo(
      { kind: "update", release: "v0.3.4", desired: ["tdd", "grill"] },
      [skill("tdd", "v0.3.4"), skill("grill", "v0.3.2")],
    );
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(within(pane).getByText("Update incomplete")).toBeInTheDocument();
    expect(
      within(pane).getByText(
        "Select Retry update to run the same release again.",
      ),
    ).toBeInTheDocument();
    expect(
      within(pane).getByText(
        sentence(
          "Update to v0.3.4 incomplete: 1 of 2 skills now use this release.",
        ),
      ),
    ).toBeInTheDocument();
    expect(
      within(pane).getAllByRole("button", { name: "Retry update" }),
    ).toHaveLength(1);
    expect(
      within(pane).queryByRole("button", { name: /^Update target/ }),
    ).not.toBeInTheDocument();
    expect(within(grid()).getByText("Update incomplete")).toBeInTheDocument();
  });

  it("names the release an unfinished deploy would install again", async () => {
    pendingRepo({ kind: "deploy", release: "v0.3.4", desired: ["tdd"] });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(within(pane).getByText("Deploy incomplete")).toBeInTheDocument();
    expect(
      within(pane).getByText(
        sentence(
          "Some deployed skills are missing from the target. Select Retry deploy to deploy release v0.3.4 again.",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("offers Retry removal on an unfinished removal", async () => {
    pendingRepo({ kind: "remove", release: "v0.3.4", desired: ["tdd"] });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(within(pane).getByText("Removal incomplete")).toBeInTheDocument();
    expect(
      within(pane).getByText(
        "The skill's files are still in the target. Select Retry removal to run the same removal again.",
      ),
    ).toBeInTheDocument();
    expect(
      within(within(pane).getByRole("status")).getByRole("button", {
        name: "Retry removal",
      }),
    ).toBeInTheDocument();
    expect(
      within(pane).getAllByRole("button", { name: "Retry removal" }),
    ).toHaveLength(1);
  });

  it("runs the retry once, and offers no second while it runs", async () => {
    const retries: string[] = [];
    stubServer(() => ({
      repos: registered(REPO),
      repo: {
        [REPO]: {
          body: {
            primitives: [skill("tdd")],
            skipped: [],
            pendingOperation: {
              kind: "deploy",
              release: "v0.3.4",
              desired: ["tdd"],
            },
          },
        },
      },
      other: (_url, init) => {
        retries.push(String(init?.body));
        return new Promise(() => {});
      },
    }));
    renderDeployState();

    const pane = await openPane(LABEL);
    const notice = within(pane).getByRole("status");
    await userEvent.click(
      within(notice).getByRole("button", { name: "Retry deploy" }),
    );

    expect(retries).toEqual([
      JSON.stringify({ target: { kind: "repo", repoPath: REPO } }),
    ]);
    const running = await within(notice).findByRole("button", {
      name: "Deploying…",
    });
    expect(running).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(running);
    expect(
      within(pane).getAllByRole("button", {
        name: /^(Retry deploy|Deploying…)/,
      }),
    ).toHaveLength(1);
    await userEvent.click(
      within(await findRow(LABEL)).getByRole("button", {
        name: `Actions for ${LABEL}`,
      }),
    );
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual(["Deploy skill"]);
    expect(retries).toHaveLength(1);
  });

  // #1272: the retry sits in its notice alone, as the pane's one primary.
  it("offers the retry in its notice only, as the one primary", async () => {
    pendingRepo({ kind: "update", release: "v0.3.4", desired: ["tdd"] });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(footLabels(pane)).toEqual(["⋯"]);
    expect(
      within(footOf(pane)).getByRole("button", {
        name: `Actions for ${LABEL}`,
      }),
    ).not.toHaveClass("bg-gray-12");
    expect(
      within(within(pane).getByRole("status")).getByRole("button", {
        name: "Retry update",
      }),
    ).toHaveClass("bg-gray-12");
  });

  it("offers the retry in the row's menu too", async () => {
    pendingRepo({ kind: "update", release: "v0.3.4", desired: ["tdd"] });
    renderDeployState();

    await userEvent.click(
      within(await findRow(LABEL)).getByRole("button", {
        name: `Actions for ${LABEL}`,
      }),
    );
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual(["Retry update", "Deploy skill"]);
  });
});

// #1272: each action beside its reason; the primary chosen by state.
describe("Deploy-state pane — where each action sits", () => {
  const edited = (name: string) => skill(name, "v0.3.2", "local-edits");

  it("keeps Deploy skill quiet at the foot of an In sync target", async () => {
    repoWith({ releaseHead: { ...BEHIND, release: "v0.3.4", changed: 0 } });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(footLabels(pane)).toEqual(["⋯"]);
    for (const button of within(pane).getAllByRole("button")) {
      expect(button).not.toHaveClass("bg-gray-12");
    }
  });

  // #1813: Update target never sits above the sentence that says to import first.
  it("puts Update target behind the foot's ⋯, and makes Import local edits the primary it would otherwise discard", async () => {
    repoWith({ primitives: [edited("tdd")], releaseHead: BEHIND });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(latestReleaseControl(pane)).toBeNull();
    expect(footLabels(pane)).toEqual(["Import local edits", "⋯"]);
    expect(
      within(footOf(pane)).getByRole("button", { name: "Import local edits" }),
    ).toHaveClass("bg-gray-12");
    const menu = await openFootMenu(pane, LABEL);
    expect(
      menu.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["Deploy skill", "Update target"]);
    expect(
      within(pane).getByText(
        sentence(
          "1 skill has changes that aren't in the latest release: tdd. Updating replaces them, so import them into the Harness first to keep them.",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("opens the Update dialog from Update target behind the foot's ⋯", async () => {
    repoWith({ primitives: [edited("tdd")], releaseHead: BEHIND });
    renderDeployState();

    const pane = await openPane(LABEL);
    const menu = await openFootMenu(pane, LABEL);
    await userEvent.click(
      menu.getByRole("menuitem", { name: "Update target" }),
    );
    expect(
      await screen.findByRole("dialog", { name: `Update ${LABEL}` }),
    ).toBeInTheDocument();
  });

  it("makes Update target the primary at the foot of a behind target without Local edits", async () => {
    repoWith({ primitives: [skill("tdd", "v0.3.2")], releaseHead: BEHIND });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(latestReleaseControl(pane)).toBeNull();
    expect(footLabels(pane)).toEqual(["Update target", "⋯"]);
    expect(
      within(footOf(pane)).getByRole("button", {
        name: `Update target ${LABEL}`,
      }),
    ).toHaveClass("bg-gray-12");
  });

  it("keeps the notice's retry the one primary on a behind target while an operation stands", async () => {
    repoWith({
      primitives: [skill("tdd", "v0.3.2")],
      releaseHead: BEHIND,
      pendingOperation: { kind: "deploy", release: "v0.3.2", desired: ["tdd"] },
    });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(
      within(pane).getByRole("button", { name: "Retry deploy" }),
    ).toHaveClass("bg-gray-12");
    expect(footLabels(pane)).toEqual(["⋯"]);
    expect(
      within(pane).queryByRole("button", { name: /^Update target/ }),
    ).toBeNull();
  });

  it("explains a plain behind target by its facts and Update target, without a sentence", async () => {
    repoWith({ primitives: [skill("tdd", "v0.3.2")], releaseHead: BEHIND });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(within(pane).queryByRole("paragraph")).toBeNull();
    expect(fact(pane, "Latest release")).toBe("v0.3.4");
    expect(footLabels(pane)).toEqual(["Update target", "⋯"]);
  });

  it("names Update target in a sentence where the newer release changed no deployed skill", async () => {
    repoWith({
      primitives: [skill("tdd", "v0.3.2")],
      releaseHead: { ...BEHIND, changed: 0 },
    });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(within(pane).getByRole("paragraph")).toHaveTextContent(
      /Select Update target\.$/,
    );
  });

  it("makes Import local edits the primary at the foot when the target is not behind", async () => {
    repoWith({ primitives: [edited("tdd")] });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(footLabels(pane)).toEqual(["Import local edits", "⋯"]);
    expect(
      within(footOf(pane)).getByRole("button", { name: "Import local edits" }),
    ).toHaveClass("bg-gray-12");
  });
  it("leaves out the local-edits sentence while an operation withholds Import local edits", async () => {
    repoWith({
      primitives: [edited("tdd")],
      pendingOperation: { kind: "deploy", release: "v0.3.2", desired: ["tdd"] },
    });
    renderDeployState();

    const pane = await openPane(LABEL);
    expect(within(pane).getByText("Deploy incomplete")).toBeInTheDocument();
    expect(
      within(pane).queryByText(/changes that aren't in the latest release/),
    ).not.toBeInTheDocument();
  });
});

describe("Deploy-state pane — a registered repository whose folder is missing", () => {
  it("reads Folder missing and says how to bring the repository back, with no failed read and no skills list", async () => {
    stubServer(() => ({
      repos: { body: { repos: [{ path: REPO, status: "folder-missing" }] } },
      repo: {
        [REPO]: { status: 403, body: { error: "not-registered" } },
      },
    }));
    renderDeployState();

    await findRow(LABEL);
    await waitFor(() => expect(cellsOf(LABEL)[1]).toBe("Folder missing"));
    await hoverOpen(within(grid()).getByText("Folder missing"));
    expect(
      await screen.findByText(
        "Maestro can't read this repository because its folder isn't at the registered path.",
      ),
    ).toBeInTheDocument();

    const pane = await openPane(LABEL);
    expect(
      within(pane).getByText(
        "There's no folder at this path, so Maestro can't read this repository. Put the folder back, then select Re-read Deploy-state. To stop tracking it, select Unregister on the Repositories screen.",
      ),
    ).toBeInTheDocument();
    expect(
      within(pane).queryByText(/Deploy-state not read/),
    ).not.toBeInTheDocument();
    expect(
      within(pane).queryByRole("heading", { name: /Deployed skills/ }),
    ).not.toBeInTheDocument();
  });
});
