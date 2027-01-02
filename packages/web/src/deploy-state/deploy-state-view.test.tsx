import type { DeployedPrimitive } from "@maestro/core";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  expectTooltipCause,
  fakeTimeouts,
  hoverOpen,
  htmlElement,
  passTime,
  sentence,
} from "../test-utils";
import { folderCountsLine } from "./deploy-state-copy";
import {
  cellsOf,
  findRow,
  globalAnswer,
  grid,
  NEVER,
  openPane,
  RECENT,
  registered,
  renderDeployState,
  rowOf,
  SERVER_BROKE,
  stubServer,
} from "./deploy-state-test-helpers";

// The Deploy-state table. The pane is in deploy-state-view-pane.test.tsx.

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const skill = (name: string, version = "v0.5.0"): DeployedPrimitive => ({
  type: "skill",
  name,
  version,
});

const head = (release: string, latestRelease: string, changed = 1) => ({
  release,
  latestRelease,
  changed,
  changedSkills: changed === 0 ? [] : ["tdd"],
  selection: ["tdd"],
  selected: 5,
  comparedAt: RECENT(),
});

const TWO_TOOLS = globalAnswer({
  claude: [skill("tdd")],
  codex: [skill("tdd")],
});

describe("Deploy-state — one table of every target", () => {
  it("stands Global without a heading above the Repositories heading", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/a", "/Users/me/b"),
      global: { body: TWO_TOOLS },
    }));
    renderDeployState();

    await findRow("…/me/b");
    for (const header of ["Target", "Release", "Status", "Skills"]) {
      expect(
        within(grid()).getByRole("columnheader", { name: new RegExp(header) }),
      ).toBeInTheDocument();
    }
    const cells = within(grid())
      .getAllByRole("gridcell")
      .map((cell) => cell.textContent);
    expect(cells).not.toContain("Global 1");
    expect(
      screen.queryByRole("button", { name: "Collapse Global" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Collapse Repositories" }),
    ).toBeInTheDocument();
    expect(cells).toContain("Repositories 2");
    // #1180: the name only; the path is the pane's Path fact.
    expect(cellsOf("Global")[0]).toBe("Global");
    expect(screen.queryByText("Claude Code")).not.toBeInTheDocument();
    expect(screen.queryByText("Codex")).not.toBeInTheDocument();
  });

  it("counts the targets once both reads have landed", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/a", "/Users/me/b"),
      global: { body: TWO_TOOLS },
    }));
    renderDeployState();

    const fact = await screen.findByRole("term");
    expect(fact).toHaveTextContent("Targets");
    expect(fact.nextElementSibling).toHaveTextContent("3");
  });

  it("does not count targets before both reads have landed", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderDeployState();

    expect(screen.queryByText("Targets")).toBeNull();
    expect(
      screen.queryByText(/no repositories registered\./i),
    ).not.toBeInTheDocument();
  });

  it("states plainly that nothing is deployed on a cold start", async () => {
    stubServer(() => ({
      repos: registered(),
      global: { body: globalAnswer({}) },
    }));
    renderDeployState();

    expect(
      await screen.findByRole("heading", { level: 2, name: "No targets yet" }),
    ).toBeInTheDocument();
    // Band 1 holds no meta text, and no Targets fact counts nothing.
    expect(screen.queryByText("Nothing deployed yet")).toBeNull();
    expect(screen.queryByText("Targets")).toBeNull();
    // With no target at all, the shared empty state says what fills the table.
    expect(
      screen.getByRole("heading", { level: 2, name: "No targets yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Select Register repository on the Repositories screen to deploy skills to a repository, or install Claude Code or Codex and start it once to deploy skills globally.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("names where repositories come from in the empty Repositories group, as information only", async () => {
    stubServer(() => ({ repos: registered(), global: { body: TWO_TOOLS } }));
    renderDeployState();

    await findRow("Global");
    const hint = within(grid()).getByText(
      "No repositories yet. Select Register repository on the Repositories screen.",
    );
    expect(within(hint).queryByRole("button")).not.toBeInTheDocument();
    expect(within(hint).queryByRole("link")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Register repository" }),
    ).not.toBeInTheDocument();
  });

  it("drops that hint once a repository is registered", async () => {
    stubServer(() => ({ repos: registered("/Users/me/a") }));
    renderDeployState();

    expect(await findRow("…/me/a")).toBeInTheDocument();
    expect(
      screen.queryByText(/no repositories yet\./i),
    ).not.toBeInTheDocument();
  });
});

describe("Deploy-state — Global and its folders", () => {
  const edited: DeployedPrimitive = { ...skill("tdd"), copy: "local-edits" };

  it("reads Global as one row, with a read-only row per folder: its path and why it needs attention", async () => {
    stubServer(() => ({
      global: {
        body: globalAnswer({ claude: [skill("tdd")], codex: [edited] }),
      },
    }));
    renderDeployState();

    await findRow("~/.agents/skills");
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("Local edits"));
    expect(cellsOf("~/.claude/skills")).toEqual([
      "~/.claude/skills Up to date",
    ]);
    expect(cellsOf("~/.agents/skills")).toEqual([
      `~/.agents/skills ${folderCountsLine({ missing: 0, notUpdated: 0, localEdits: 1 })}`,
    ]);
    const clean = within(rowOf("~/.claude/skills"));
    const deviating = within(rowOf("~/.agents/skills"));
    expect(clean.getByText("~/.claude/skills").parentElement).toHaveClass(
      "text-gray-11",
    );
    expect(clean.getByText("Up to date")).toHaveClass("text-gray-11");
    expect(deviating.getByText("~/.agents/skills").parentElement).toHaveClass(
      "text-gray-11",
    );
    expect(deviating.getByText(/with local edits/)).not.toHaveClass(
      "text-gray-11",
    );
    // No action on a folder: no ⋮, and a press opens no pane.
    for (const path of ["~/.claude/skills", "~/.agents/skills"]) {
      expect(within(rowOf(path)).queryAllByRole("button")).toEqual([]);
    }
    await userEvent.click(
      htmlElement(
        within(rowOf("~/.claude/skills")).getAllByRole("gridcell")[0],
      ),
    );
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("leaves the folder of a tool not detected out of the table", async () => {
    stubServer(() => ({
      global: { body: globalAnswer({ claude: [skill("tdd")] }) },
    }));
    renderDeployState();

    await findRow("~/.claude/skills");
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("In sync"));
    expect(grid()).not.toHaveTextContent("~/.agents/skills");
  });

  it("shows a folder's counts at once, and a placeholder past 1.3 s in a folder still read", async () => {
    fakeTimeouts();
    try {
      stubServer(() => ({
        global: {
          body: globalAnswer({ claude: [skill("tdd")], codex: [edited] }),
        },
        drift: { global: { body: { behind: [] }, heldUntil: NEVER } },
      }));
      renderDeployState();

      await findRow("~/.agents/skills");
      expect(cellsOf("~/.agents/skills")).toEqual([
        `~/.agents/skills ${folderCountsLine({ missing: 0, notUpdated: 0, localEdits: 1 })}`,
      ]);
      const placeholder = () =>
        rowOf("~/.claude/skills").querySelector("[aria-busy=true] > *");
      expect(placeholder()).toBeNull();
      passTime(1300);
      expect(placeholder()).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads a clean folder Up to date under a Global that reads In sync, the word its pane row shows", async () => {
    stubServer(() => ({
      global: {
        body: globalAnswer({ claude: [skill("tdd")], codex: [skill("tdd")] }),
      },
    }));
    renderDeployState();

    await findRow("~/.agents/skills");
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("In sync"));
    expect(cellsOf("~/.claude/skills")).toEqual([
      "~/.claude/skills Up to date",
    ]);
    expect(cellsOf("~/.agents/skills")).toEqual([
      "~/.agents/skills Up to date",
    ]);

    const pane = await openPane("Global");
    const folders = within(pane).getByRole("list", { name: "Global folders" });
    expect(
      within(folders)
        .getAllByRole("listitem")
        .map((item) => item.textContent?.split("~")[0]),
    ).toEqual(["✓Up to date", "✓Up to date"]);
  });

  it("names no tool and no ~/.apm path in the table", async () => {
    stubServer(() => ({ global: { body: TWO_TOOLS } }));
    renderDeployState();

    await findRow("~/.agents/skills");
    expect(grid()).not.toHaveTextContent(/Claude Code|Codex|Cursor|~\/\.apm/);
  });
});

describe("Deploy-state — Release, Status and Skills", () => {
  it("states the release, or the pair when a newer one exists", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/a", "/Users/me/b"),
      repo: {
        "/Users/me/a": {
          body: {
            primitives: [skill("tdd", "v0.3.2")],
            skipped: [],
            releaseHead: head("v0.3.2", "v0.3.4"),
          },
        },
        "/Users/me/b": {
          body: {
            primitives: [skill("tdd", "v0.3.4")],
            skipped: [],
            releaseHead: head("v0.3.4", "v0.3.4", 0),
          },
        },
      },
    }));
    renderDeployState();

    await findRow("…/me/b");
    await waitFor(() =>
      expect(cellsOf("…/me/a").slice(1)).toEqual([
        "Behind",
        "v0.3.2 → v0.3.4",
        "1",
      ]),
    );
    expect(cellsOf("…/me/b").slice(1)).toEqual(["In sync", "v0.3.4", "1"]);
    // The arrow is drawn; a screen reader hears the word.
    const release = htmlElement(
      within(rowOf("…/me/a")).getAllByRole("gridcell")[2],
    );
    expect(within(release).getByText("→")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(within(release).getByText("to")).toHaveClass("sr-only");
  });

  it("reads an empty target as Empty, with a dash for its release and skills", async () => {
    stubServer(() => ({
      global: { body: globalAnswer({ codex: [] }) },
    }));
    renderDeployState();

    await findRow("Global");
    await waitFor(() =>
      expect(cellsOf("Global").slice(1)).toEqual(["Empty", "—", "—"]),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("never reads a target holding only an unsupported entry as empty", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/project"),
      repo: {
        "/Users/me/project": {
          body: {
            primitives: [],
            skipped: [
              {
                reason: "unsupported-type",
                virtualPath: "hooks/format",
                packageType: "claude_hook",
              },
            ],
          },
        },
      },
    }));
    renderDeployState();

    await findRow("…/me/project");
    await waitFor(() => expect(cellsOf("…/me/project")[1]).toBe("In sync"));
    expect(screen.queryByText("Empty")).not.toBeInTheDocument();
  });

  it("reads a target holding an invalid record as Attention, never In sync", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/project"),
      repo: {
        "/Users/me/project": {
          body: {
            primitives: [],
            skipped: [
              {
                reason: "invalid-package",
                virtualPath: "skills/tdd",
                packageType: "invalid",
              },
            ],
          },
        },
      },
    }));
    renderDeployState();

    await findRow("…/me/project");
    await waitFor(() => expect(cellsOf("…/me/project")[1]).toBe("Attention"));
  });

  it("reads every Global folder as Attention while a global record needs it", async () => {
    stubServer(() => ({
      global: {
        body: globalAnswer(
          { claude: [], codex: [] },
          {
            skipped: [
              {
                reason: "invalid-package",
                virtualPath: "skills/tdd",
                packageType: "invalid",
              },
            ],
          },
        ),
      },
    }));
    renderDeployState();

    await findRow("Global");
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("Attention"));
    expect(cellsOf("~/.claude/skills")).toEqual(["~/.claude/skills Attention"]);
    expect(cellsOf("~/.agents/skills")).toEqual(["~/.agents/skills Attention"]);
  });

  it("reads a target with a no-longer-released skill as Attention", async () => {
    stubServer(() => ({
      global: { body: globalAnswer({ claude: [skill("tdd")] }) },
      drift: {
        global: {
          body: {
            behind: [
              {
                name: "tdd",
                current: "v0.5.0",
                latest: "v0.5.1",
                reading: "no-longer-released",
              },
            ],
          },
        },
      },
    }));
    renderDeployState();

    await findRow("Global");
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("Attention"));
  });

  it("names another origin instead of calling a target empty (#655)", async () => {
    stubServer(() => ({
      global: {
        body: globalAnswer({ claude: [] }, { otherOrigins: ["acme/harness"] }),
      },
    }));
    renderDeployState();

    await findRow("Global");
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("Other origin"));
  });

  it("reads a target pinned per skill as a fact, with the release most skills sit on", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/project"),
      repo: {
        "/Users/me/project": {
          body: {
            primitives: [skill("tdd", "v0.3.1"), skill("jobs", "v0.3.0")],
            skipped: [],
            pinnedPerSkill: [
              { release: "v0.3.1", skills: 1 },
              { release: "v0.3.0", skills: 1 },
            ],
          },
        },
      },
    }));
    renderDeployState();

    await findRow("…/me/project");
    await waitFor(() =>
      expect(cellsOf("…/me/project").slice(1)).toEqual([
        "Pinned per skill",
        "v0.3.1",
        "2",
      ]),
    );
  });

  it("maps the global drift onto the folder where the skill is deployed only", async () => {
    stubServer(() => ({
      global: { body: globalAnswer({ claude: [skill("tdd")], codex: [] }) },
      drift: {
        global: {
          body: {
            behind: [
              {
                name: "tdd",
                current: "v0.5.0",
                latest: "v0.5.1",
                reading: "behind",
              },
            ],
          },
        },
      },
    }));
    renderDeployState();

    await findRow("Global");
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("Behind"));
    // Behind is Global's own axis; the folder holds the release it was given.
    expect(cellsOf("~/.claude/skills")).toEqual([
      "~/.claude/skills Up to date",
    ]);
    expect(cellsOf("~/.agents/skills")).toEqual(["~/.agents/skills Empty"]);
  });

  it("does not read Behind when the only behind skill is not deployed here", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/project"),
      repo: {
        "/Users/me/project": {
          body: { primitives: [skill("tdd")], skipped: [] },
        },
      },
      drift: {
        "/Users/me/project": {
          body: {
            behind: [
              {
                name: "foo",
                current: "v1.0.0",
                latest: "v1.1.0",
                reading: "behind",
              },
            ],
          },
        },
      },
    }));
    renderDeployState();

    await findRow("…/me/project");
    await waitFor(() => expect(cellsOf("…/me/project")[1]).toBe("In sync"));
  });

  it("reads a check that could not run as Unknown, never In sync", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/project"),
      repo: {
        "/Users/me/project": {
          body: { primitives: [skill("tdd")], skipped: [] },
        },
      },
      drift: { "/Users/me/project": { body: { ok: false } } },
    }));
    renderDeployState();

    await findRow("…/me/project");
    await waitFor(() => expect(cellsOf("…/me/project")[1]).toBe("Unknown"));
  });

  it("claims no reading for a repository whose deploy-state was not read", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/project"),
      repo: { "/Users/me/project": SERVER_BROKE },
      drift: {
        "/Users/me/project": {
          body: {
            behind: [
              {
                name: "tdd",
                current: "v0.5.0",
                latest: "v0.5.1",
                reading: "behind",
              },
            ],
          },
        },
      },
    }));
    renderDeployState();

    await findRow("…/me/project");
    await waitFor(() => expect(cellsOf("…/me/project")[1]).toBe("Unknown"));
  });

  it("holds one reason and the read age in the status hover card", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/a"),
      repo: {
        "/Users/me/a": {
          body: {
            primitives: [skill("tdd", "v0.3.2")],
            skipped: [],
            releaseHead: { ...head("v0.3.2", "v0.3.4", 2), selected: 5 },
          },
        },
      },
    }));
    renderDeployState();

    await findRow("…/me/a");
    await hoverOpen(await within(rowOf("…/me/a")).findByText("Behind"));

    const reason = await screen.findByText(
      sentence(
        "2 of 5 deployed skills changed in v0.3.4. Select Update target to move this target to v0.3.4.",
      ),
    );
    const card = reason.parentElement as HTMLElement;
    expect(
      Array.from(card.querySelectorAll("p"), (line) => line.textContent),
    ).toEqual([
      "2 of 5 deployed skills changed in v0.3.4. Select Update target to move this target to v0.3.4.",
      "Read just now",
    ]);
  });

  // #1448 G22: one screen never shows two ages for one target.
  it("dates the status hover card by the same oldest reading as band 2", async () => {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    stubServer(() => ({
      repos: registered("/Users/me/a", "/Users/me/b"),
      repo: {
        "/Users/me/a": {
          body: {
            primitives: [skill("tdd", "v0.3.2")],
            skipped: [],
            releaseHead: { ...head("v0.3.2", "v0.3.4", 2), selected: 5 },
          },
        },
        "/Users/me/b": {
          body: {
            primitives: [skill("tdd", "v0.3.2")],
            skipped: [],
            releaseHead: {
              ...head("v0.3.2", "v0.3.4", 2),
              selected: 5,
              comparedAt: hourAgo,
            },
          },
        },
      },
    }));
    renderDeployState();

    await findRow("…/me/a");
    expect(await screen.findByText("1 h ago")).toBeInTheDocument();
    await hoverOpen(await within(rowOf("…/me/a")).findByText("Behind"));

    const reason = await screen.findByText(
      sentence(
        "2 of 5 deployed skills changed in v0.3.4. Select Update target to move this target to v0.3.4.",
      ),
    );
    expect(
      Array.from(
        htmlElement(reason.parentElement).querySelectorAll("p"),
        (line) => line.textContent,
      ),
    ).toContain("Read 1 h ago");
  });
});

describe("Deploy-state — failed reads", () => {
  it("states a failed global read at the top, with its re-read, never as no tools", async () => {
    stubServer(() => ({
      global: { status: 422, body: { error: "malformed" } },
    }));
    renderDeployState();

    const notice = await screen.findByText("Couldn't read Deploy-state");
    expect(notice.closest("[role=status]")).toHaveTextContent(
      "Select Re-read Deploy-state to read every target again.Couldn't read Global.",
    );
    expect(
      screen.queryByText(/install claude code or codex/i),
    ).not.toBeInTheDocument();
  });

  it("reads Read failed in band 2 when its own read fails", async () => {
    stubServer(() => ({
      global: { status: 422, body: { error: "malformed" } },
    }));
    renderDeployState();

    await screen.findByText("Couldn't read Deploy-state");
    expect(document.querySelector('[data-band="2"]')).toHaveTextContent(
      "Read failed",
    );
  });

  it("states a failed registry read, never the register hint", async () => {
    stubServer(() => ({ repos: SERVER_BROKE }));
    renderDeployState();

    expect(
      await screen.findByText(
        "Couldn't read the list of registered repositories.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/no repositories yet\./i),
    ).not.toBeInTheDocument();
  });

  // #1393: the failures share Re-read Deploy-state, so the band shows one.
  it("merges several failed reads into one notice that names each part", async () => {
    stubServer(() => ({
      repos: SERVER_BROKE,
      global: { status: 422, body: { error: "malformed" } },
    }));
    renderDeployState();

    expect(
      await screen.findByText(
        "Couldn't read Global and the list of registered repositories.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Couldn't read Deploy-state")).toHaveLength(1);
    expect(
      screen.getAllByRole("button", { name: "Re-read Deploy-state" }),
    ).toHaveLength(2);
  });

  it("states a missing tool in the Global group, never in the band", async () => {
    stubServer(() => ({ repos: registered("/Users/me/a") }));
    renderDeployState();

    await findRow("…/me/a");
    expect(
      within(grid()).getByRole("gridcell", { name: "Global" }),
    ).toBeInTheDocument();
    expect(
      within(grid()).getByText(
        "Install Claude Code or Codex and start it once to deploy skills globally.",
      ),
    ).toBeInTheDocument();
    expect(
      within(grid()).getByText("Then select Re-read Deploy-state."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No supported tool detected"),
    ).not.toBeInTheDocument();
  });

  it("shows an install hint when no supported tool is detected, skipped entries still named", async () => {
    stubServer(() => ({
      global: {
        body: {
          ...globalAnswer({}),
          skipped: [
            {
              reason: "unsupported-type",
              virtualPath: "hooks/pre-commit",
              packageType: "claude_hook",
            },
          ],
        },
      },
    }));
    renderDeployState();

    await screen.findByText(/install claude code or codex/i);
    // With no tool row to open, the Global group's line names them.
    expect(
      within(grid()).getByText(sentence(/hooks\/pre-commit is deployed as/i)),
    ).toBeInTheDocument();
  });

  it("gives Filter and Display the first group line when there are no targets", async () => {
    stubServer(() => ({
      global: {
        body: {
          ...globalAnswer({}),
          skipped: [
            {
              reason: "unsupported-type",
              virtualPath: "hooks/pre-commit",
              packageType: "claude_hook",
            },
          ],
        },
      },
    }));
    renderDeployState();

    await screen.findByText(/install claude code or codex/i);
    for (const name of ["Filter", "Display"]) {
      expectTooltipCause(
        screen.getByRole("button", { name }),
        "Install Claude Code or Codex and start it once to deploy skills globally.",
      );
    }
  });

  it("gives Filter and Display the empty state's heading on a cold start", async () => {
    stubServer(() => ({
      repos: registered(),
      global: { body: globalAnswer({}) },
    }));
    renderDeployState();

    await screen.findByRole("heading", { level: 2, name: "No targets yet" });
    for (const name of ["Filter", "Display"]) {
      expectTooltipCause(
        screen.getByRole("button", { name }),
        "No targets yet",
      );
    }
  });
});

describe("Deploy-state — Re-read and freshness", () => {
  it("keeps the rows on screen while the slow Behind check still runs", async () => {
    stubServer(() => ({
      global: { body: TWO_TOOLS },
      drift: { global: { body: { behind: [] }, heldUntil: NEVER } },
    }));
    fakeTimeouts();
    renderDeployState();
    await findRow("Global");

    // Past the 1.3 s after which a running read draws skeleton rows.
    passTime(1500);
    expect(rowOf("Global")).toBeInTheDocument();
    expect(grid()).not.toHaveAttribute("aria-busy");
  });

  it("re-reads every target and bypasses the 5-minute Behind cache", async () => {
    const fetchMock = stubServer(() => ({
      repos: registered("/Users/me/a"),
      global: { body: TWO_TOOLS },
    }));
    renderDeployState();
    await findRow("…/me/a");
    await waitFor(() => expect(cellsOf("…/me/a")[1]).toBe("Empty"));
    const driftReads = () =>
      fetchMock.mock.calls.filter(([url]) =>
        String(url).startsWith("/api/drift"),
      ).length;
    const before = driftReads();

    await userEvent.click(
      screen.getByRole("button", { name: "Re-read Deploy-state" }),
    );

    await waitFor(() => expect(driftReads()).toBe(before + 2));
  });

  it("dates the oldest reading in band 2, after the Targets fact and before Re-read", async () => {
    stubServer(() => ({ global: { body: TWO_TOOLS } }));
    renderDeployState();

    const read = await screen.findByText("just now");
    const band = htmlElement(read.closest('[data-band="2"]'));
    expect(band.querySelector("dt")?.textContent).toBe("Targets");
    expect(
      read.compareDocumentPosition(
        within(band).getByRole("button", { name: "Re-read Deploy-state" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("ticks band 2 and the status hover card while the screen stays open", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fetchMock = stubServer(() => ({
        repos: registered("/Users/me/a"),
        repo: {
          "/Users/me/a": {
            body: {
              primitives: [skill("tdd", "v0.3.2")],
              skipped: [],
              releaseHead: { ...head("v0.3.2", "v0.3.4", 2), selected: 5 },
            },
          },
        },
      }));
      renderDeployState();
      await findRow("…/me/a");
      expect(await screen.findByText("just now")).toBeInTheDocument();
      await hoverOpen(await within(rowOf("…/me/a")).findByText("Behind"));
      const card = (
        await screen.findByText(
          sentence(
            "2 of 5 deployed skills changed in v0.3.4. Select Update target to move this target to v0.3.4.",
          ),
        )
      ).parentElement as HTMLElement;
      expect(within(card).getByText("Read just now")).toBeInTheDocument();
      const reads = fetchMock.mock.calls.length;

      await act(() => vi.advanceTimersByTimeAsync(2 * 60_000));

      // Band 2 and the card, each once.
      expect(screen.getByText("2 min ago")).toBeInTheDocument();
      expect(within(card).getByText("Read 2 min ago")).toBeInTheDocument();
      expect(fetchMock.mock.calls.length).toBe(reads);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Deploy-state — rows and their menu", () => {
  it("opens the pane of the target another screen asked for", async () => {
    stubServer(() => ({ global: { body: TWO_TOOLS } }));
    renderDeployState("global");

    expect(
      await screen.findByRole("complementary", { name: "Global detail" }),
    ).toBeInTheDocument();
  });

  it("opens the pane of a repository another screen asked for", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/a", "/Users/me/b"),
      global: { body: TWO_TOOLS },
    }));
    renderDeployState("repo:/Users/me/b");

    expect(
      await screen.findByRole("complementary", { name: "…/me/b detail" }),
    ).toBeInTheDocument();
  });

  it("opens no pane and states nothing for a repository it does not list", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/a"),
      global: { body: TWO_TOOLS },
    }));
    renderDeployState("repo:/Users/me/gone");

    await findRow("…/me/a");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("opens Deploy skill from a row's menu in the Inventory", async () => {
    stubServer(() => ({ global: { body: TWO_TOOLS } }));
    renderDeployState();

    await userEvent.click(
      within(await findRow("Global")).getByRole("button", {
        name: "Actions for Global",
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Deploy skill" }),
    );

    expect(await screen.findByText("inventory view")).toBeInTheDocument();
  });

  it("keeps rows free of buttons other than the ⋮ menu", async () => {
    stubServer(() => ({ global: { body: TWO_TOOLS } }));
    renderDeployState();

    const row = await findRow("Global");
    expect(
      within(row)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Actions for Global"]);
  });

  it("names the Global/Repository split Target in Filter and Display", async () => {
    stubServer(() => ({ global: { body: TWO_TOOLS } }));
    renderDeployState();
    await findRow("Global");

    await userEvent.click(screen.getByRole("button", { name: /^Filter/ }));
    const filter = await screen.findByRole("menu");
    expect(within(filter).getByText("Target")).toBeInTheDocument();
    expect(within(filter).queryByText("Kind")).toBeNull();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: /^Display/ }));
    expect(
      await screen.findByRole("menuitemradio", { name: "Target" }),
    ).toBeInTheDocument();
  });

  it("offers Status in Display and groups an unread target under Not read yet", async () => {
    stubServer(() => ({
      repos: registered("/Users/me/a", "/Users/me/b"),
      global: { body: TWO_TOOLS },
      repo: {
        "/Users/me/a": { body: { primitives: [skill("tdd")], skipped: [] } },
      },
      // A Behind check that never answers: no skeleton waits on it.
      drift: { "/Users/me/a": { body: { behind: [] }, heldUntil: NEVER } },
    }));
    renderDeployState();
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("In sync"));

    await userEvent.click(screen.getByRole("button", { name: /^Display/ }));
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Status" }),
    );
    await userEvent.keyboard("{Escape}");

    const rows = within(grid()).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      "In sync 1",
      expect.stringMatching(/^Global/),
      expect.stringContaining("~/.claude/skills"),
      expect.stringContaining("~/.agents/skills"),
      "Empty 1",
      expect.stringContaining("…/me/b"),
      "Not read yet 1",
      expect.stringContaining("…/me/a"),
    ]);
  });

  it("filters the table by status and says why no row shows", async () => {
    stubServer(() => ({ global: { body: TWO_TOOLS } }));
    renderDeployState();
    await findRow("Global");
    await waitFor(() => expect(cellsOf("Global")[1]).toBe("In sync"));

    await userEvent.click(screen.getByRole("button", { name: /^Filter/ }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", { name: "Behind" }),
    );
    await userEvent.keyboard("{Escape}");

    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "No targets match the filters",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Clear filters to show the targets."),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Clear filters" }),
    );
    expect(await findRow("Global")).toBeInTheDocument();
  });
});
