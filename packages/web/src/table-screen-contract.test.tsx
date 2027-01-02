import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CategoryList } from "@maestro/core";
import type { QueryClient } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  globalAnswer,
  NEVER,
  registered,
  renderDeployState,
  stubServer,
} from "./deploy-state/deploy-state-test-helpers";
import { driftViewModel } from "./drift/drift-view-model";
import {
  RELEASED,
  renderHarness,
  row as stageRow,
  stubHarnessServer,
  withStages,
} from "./harness/harness-flow-fixture";
import { pullRequest } from "./harness/stage-row-fixture";
import { PromptsPanel } from "./prompts/prompts-panel";
import {
  type FakeRegistry,
  renderRepositories,
  stubRegistry,
} from "./registry/repositories-test-helpers";
import { skillStateLine } from "./skills/skills-copy";
import { SkillsPanel } from "./skills/skills-panel";
import { SkillsView } from "./skills/skills-view";
import { sourceFileNames } from "./source-file-names";
import {
  fakeTimeouts,
  focusByKeyboard,
  hoverOpen,
  htmlElement,
  jsonResponse,
  measureAs,
  noCategories,
  passTime,
  readyView,
  renderAtUrl,
  renderWithQuery,
  shownFloats,
} from "./test-utils";
import { plainText } from "./ui/phrase";

// Proves each table screen runs on `TableScreen`, not the module itself, and
// that its Status card, name cell and row actions follow the shared rules.

/** One row whose Status card and name the checks open. */
type StatusCard = {
  render: () => void;
  name: string;
  badge: string;
  body: string;
  /** Null where the screen knows no read age. */
  readAge: string | null;
};

/** One row whose Status is still being read. */
type StatusStillReading = { render: () => void; name: string };

type Row = {
  /** The screen's source, from `packages/web/src`. */
  file: string;
  name: string;
  render: () => void;
  /** A read that answers with no rows, and the empty state's title. */
  empty: { render: () => void; title: string };
  /** Null for a screen without a hover card. */
  card: StatusCard | null;
  /** Null for a screen whose Status is never read apart from its rows. */
  reading: StatusStillReading | null;
  /** Header names in order: checkbox, name, Status, secondary, GitHub, ⋮. */
  columns: string[];
  /** The columns off until Display switches them on. */
  off: string[];
  actions: RowActions;
  leaves: RowLeaves;
};

/** Two rows, the first of which a later read no longer holds. */
type RowLeaves = {
  render: () => { queryClient: QueryClient };
  first: string;
  /** The row that takes the first one's place. */
  next: string;
  /** The server stops holding the first row. */
  drop: () => void;
};

const deployStateLeaves = (): RowLeaves => {
  let repos = ["/Users/me/a", "/Users/me/b"];
  return {
    render: () => {
      stubServer(() => ({ repos: registered(...repos) }));
      return renderDeployState();
    },
    first: "…/me/a",
    next: "…/me/b",
    drop: () => {
      repos = ["/Users/me/b"];
    },
  };
};

const harnessLeaves = (): RowLeaves => {
  const proposal = (skills: string[]) =>
    withStages(RELEASED, {
      proposal: skills.map((skill) =>
        stageRow("pending-proposal", skill, "not-yet-proposed"),
      ),
    });
  const read = { body: proposal(["alpha", "beta"]) };
  return {
    render: () => {
      stubHarnessServer({ read });
      return renderHarness();
    },
    first: "alpha",
    next: "beta",
    drop: () => {
      read.body = proposal(["beta"]);
    },
  };
};

const skillsLeaves = (): RowLeaves => {
  let names = ["alpha", "beta"];
  return {
    render: () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async (input: RequestInfo | URL) =>
            noCategories(input) ??
            (String(input).startsWith("/api/registry")
              ? jsonResponse({ repos: [] })
              : String(input) === "/api/inventory/primitives"
                ? jsonResponse({
                    primitives: names.map((name) => ({
                      type: "skill",
                      name,
                      description: "A skill.",
                    })),
                    unreadTypes: [],
                  })
                : new Promise<Response>(() => {})),
        ),
      );
      return renderWithQuery(
        <MemoryRouter useTransitions={false}>
          <SkillsPanel />
        </MemoryRouter>,
      );
    },
    first: "alpha",
    next: "beta",
    drop: () => {
      names = ["beta"];
    },
  };
};

// The Inventory read answers these prompts and the categories read an empty
// list, so the selection column shows; every other read never answers.
const renderPrompts = (names: () => readonly string[]) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) =>
      String(input) === "/api/categories"
        ? jsonResponse({
            categories: [],
            assignments: [],
          } satisfies CategoryList)
        : String(input) === "/api/inventory/primitives"
          ? jsonResponse({
              primitives: names().map((name) => ({
                type: "prompt",
                name,
                description: "A prompt.",
                path: `.maestro/prompts/${name}.md`,
                pendingRelease: null,
                text: "Do the thing.",
                nameValid: true,
              })),
              unreadTypes: [],
            })
          : new Promise<Response>(() => {}),
    ),
  );
  return renderWithQuery(
    <MemoryRouter useTransitions={false}>
      <PromptsPanel />
    </MemoryRouter>,
  );
};

const promptsLeaves = (): RowLeaves => {
  let names = ["alpha", "beta"];
  return {
    render: () => renderPrompts(() => names),
    first: "alpha",
    next: "beta",
    drop: () => {
      names = ["beta"];
    },
  };
};

const repositoriesLeaves = (): RowLeaves => {
  const registry: FakeRegistry = {
    repos: [
      { path: "/home/me/acme-api", status: "ready" },
      { path: "/home/me/acme-web", status: "ready" },
    ],
  };
  return {
    render: () => {
      stubRegistry(registry);
      return renderRepositories();
    },
    first: "…/me/acme-api",
    next: "…/me/acme-web",
    drop: () => {
      registry.repos = registry.repos.slice(1);
    },
  };
};

/** One row whose ⋮ menu, and pane foot where the screen has a pane, the checks open. */
type RowActions = {
  render: () => void;
  name: string;
  /** Every destructive item the row offers, in ⋮ order. */
  destructive: string[];
  pane: boolean;
  /** Null where every ⋮ item opens a dialog or another screen. */
  write: DirectWrite | null;
  /** One ⋮ item: whether it opens a dialog, and whether it opens the pane. */
  item: { label: string; dialog: boolean; opensPane: boolean };
};

/** A ⋮ item that runs its write at once, with no dialog of its own. */
type DirectWrite = {
  render: () => void;
  name: string;
  item: string;
  /** The pane's foot offers it too. */
  foot: boolean;
  /** Its ⋮ item leaves focus on ⋮, which keeps it once the write settles. */
  staysOnMenu: boolean;
};

// Every write the server is sent from here on stays running until released.
const holdWrites = () => {
  const answer = fetch;
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      (init?.method ?? "GET") === "GET"
        ? answer(input, init)
        : released.then(() => answer(input, init)),
    ),
  );
  return release;
};

// A target behind its latest release: its Status card and its Update target.
const renderBehindTarget = () => {
  stubServer(() => ({
    repos: registered("/Users/me/a"),
    repo: {
      "/Users/me/a": {
        body: {
          primitives: [{ type: "skill", name: "tdd", version: "v0.3.2" }],
          skipped: [],
          releaseHead: {
            release: "v0.3.2",
            latestRelease: "v0.3.4",
            changed: 2,
            changedSkills: ["tdd"],
            selection: ["tdd"],
            selected: 5,
            comparedAt: new Date().toISOString(),
          },
        },
      },
    },
  }));
  renderDeployState();
};

const renderSkillsRow = () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
  renderAtUrl(
    <SkillsView
      assignments={undefined}
      categoryNames={undefined}
      primitives={[TDD]}
      repos={[]}
      registryReady
      harness={{
        origin: "github.com/acme/harness",
        latestRelease: { known: true, version: "v1.4.0" },
      }}
      reads={[]}
      targets={[
        {
          pending: undefined,
          label: "Claude Code",
          target: { kind: "global" },
          deployed: readyView(["tdd"]),
          primitives: [{ type: "skill", name: "tdd", version: "v1.0.0" }],
          drift: driftViewModel({ data: { behind: [] }, isError: false }),
        },
      ]}
      failure={null}
      reading={false}
      onReread={() => {}}
      arrival={null}
      clone={{ kind: "checking" }}
      waiting={new Map()}
      onDeleted={() => {}}
    />,
    "/inventory/skills",
  );
};

/** A pane whose sub-list the row-shape check opens. */
type PaneSubList = {
  file: string;
  render: () => void;
  /** The table row whose pane holds the sub-list. */
  row: string;
  heading: string;
  item: string;
  value: string;
  /** The ⋮ item that carries the row's GitHub page, where it has one. */
  githubItem: string | null;
  /** Every destructive item the row's ⋮ offers, in ⋮ order. */
  destructive: string[];
};

const PANE_SUB_LISTS: PaneSubList[] = [
  {
    file: "deploy-state/deploy-state-view.tsx",
    render: () => {
      stubServer(() => ({
        repos: registered("/Users/me/a"),
        repo: {
          "/Users/me/a": {
            body: {
              primitives: [
                {
                  type: "skill",
                  name: "tdd",
                  version: "v0.3.2",
                  github: {
                    kind: "link",
                    url: "https://github.com/acme/harness/tree/v0.3.2/skills/tdd",
                  },
                },
              ],
              skipped: [],
            },
          },
        },
      }));
      renderDeployState();
    },
    row: "…/me/a",
    heading: "Deployed skills 1",
    item: "tdd",
    value: "v0.3.2",
    githubItem: "View skill on GitHub",
    destructive: ["Remove skill"],
  },
  {
    file: "skills/skills-view.tsx",
    render: renderSkillsRow,
    row: "tdd",
    heading: "Deployed to 1",
    item: "Claude Code",
    value: "v1.0.0",
    githubItem: null,
    destructive: ["Remove from"],
  },
];

const TDD = {
  type: "skill" as const,
  name: "tdd",
  path: ".apm/skills/tdd",
  pendingRelease: null,
  description: "Test first.",
};

// The Harness read the Skills band states its facts from.
const harnessRead = (input: RequestInfo | URL): Response | null =>
  String(input) === "/api/harness" ? jsonResponse(RELEASED) : null;

const ON_TABLE_SCREEN: Row[] = [
  {
    file: "deploy-state/deploy-state-view.tsx",
    name: "Deploy-state",
    leaves: deployStateLeaves(),
    render: () => {
      stubServer(() => ({ repos: registered("/Users/me/a") }));
      renderDeployState();
    },
    empty: {
      render: () => {
        stubServer(() => ({
          repos: registered(),
          global: { body: globalAnswer({}) },
        }));
        renderDeployState();
      },
      title: "No targets yet",
    },
    card: {
      render: renderBehindTarget,
      name: "…/me/a",
      badge: "Behind",
      body: "2 of 5 deployed skills changed in v0.3.4.",
      readAge: "Read just now",
    },
    reading: {
      render: () => {
        stubServer(() => ({
          global: {
            body: globalAnswer({
              claude: [{ type: "skill", name: "tdd", version: "v1" }],
            }),
          },
          drift: { global: { body: { behind: [] }, heldUntil: NEVER } },
        }));
        renderDeployState();
      },
      name: "Global",
    },
    columns: ["Target", "Status", "Release", "Skills", "GitHub", "Actions"],
    off: [],
    // A target row removes nothing; its skills' removal sits in the pane's
    // sub-list. Every item that stays on the screen opens the pane.
    actions: {
      render: renderBehindTarget,
      name: "…/me/a",
      destructive: [],
      pane: true,
      write: {
        render: () => {
          stubServer(() => ({
            repos: registered("/Users/me/a"),
            repo: {
              "/Users/me/a": {
                body: {
                  primitives: [
                    { type: "skill", name: "tdd", version: "v0.3.2" },
                  ],
                  skipped: [],
                  pendingOperation: {
                    kind: "deploy",
                    release: "v0.3.4",
                    desired: ["tdd"],
                  },
                },
              },
            },
          }));
          renderDeployState();
        },
        name: "…/me/a",
        item: "Retry deploy",
        foot: true,
        staysOnMenu: false,
      },
      item: { label: "Update target", dialog: true, opensPane: true },
    },
  },
  {
    file: "harness/harness-view.tsx",
    name: "Harness",
    leaves: harnessLeaves(),
    render: () => {
      stubHarnessServer({ read: { body: RELEASED } });
      renderHarness();
    },
    empty: {
      render: () => {
        stubHarnessServer({ read: { body: RELEASED } });
        renderHarness();
      },
      title: "No changes yet",
    },
    card: {
      render: () => {
        stubHarnessServer({
          read: {
            body: withStages(RELEASED, {
              proposal: [
                stageRow("pending-proposal", "tdd", "not-yet-proposed"),
              ],
            }),
          },
        });
        renderHarness();
      },
      name: "tdd",
      badge: "Not yet proposed",
      body: "Your local copy differs from the next release.",
      readAge: "Not read yet",
    },
    reading: null,
    columns: [
      "Select skills and prompts",
      "Name",
      "Status",
      "Type",
      "Change",
      "Pull request",
      "Also in",
      "Actions",
    ],
    off: [],
    // A proposed deletion in review: withdrawn or undone in the clone.
    actions: {
      render: () => {
        stubHarnessServer({
          read: {
            body: withStages(RELEASED, {
              review: [
                stageRow("pending-review", "old-skill", "waiting-for-review", {
                  change: "deletion",
                  requests: [pullRequest(45, "old-skill")],
                  restorable: true,
                }),
              ],
            }),
          },
        });
        renderHarness();
      },
      name: "old-skill",
      destructive: ["Withdraw proposal", "Restore skill"],
      pane: true,
      write: {
        render: () => {
          stubHarnessServer({
            read: {
              body: withStages(RELEASED, {
                proposal: [
                  stageRow("pending-proposal", "tdd", "not-yet-proposed"),
                ],
              }),
            },
            promote: {
              body: {
                branch: "maestro/tdd",
                pullRequestUrl:
                  "https://github.com/acme/harness/compare/main...maestro/tdd?expand=1",
              },
            },
          });
          renderHarness();
        },
        name: "tdd",
        item: "Propose change",
        foot: true,
        staysOnMenu: true,
      },
      item: { label: "Withdraw proposal", dialog: true, opensPane: false },
    },
  },
  {
    file: "skills/skills-view.tsx",
    name: "Skills",
    leaves: skillsLeaves(),
    render: () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async (input: RequestInfo | URL) =>
            noCategories(input) ??
            harnessRead(input) ??
            (String(input).startsWith("/api/registry")
              ? jsonResponse({ repos: [] })
              : jsonResponse({ primitives: [], unreadTypes: [] })),
        ),
      );
      renderWithQuery(
        <MemoryRouter useTransitions={false}>
          <SkillsPanel />
        </MemoryRouter>,
      );
    },
    empty: {
      render: () => {
        vi.stubGlobal(
          "fetch",
          vi.fn(
            async (input: RequestInfo | URL) =>
              noCategories(input) ??
              harnessRead(input) ??
              (String(input).startsWith("/api/registry")
                ? jsonResponse({ repos: [] })
                : jsonResponse({ primitives: [], unreadTypes: [] })),
          ),
        );
        renderWithQuery(
          <MemoryRouter useTransitions={false}>
            <SkillsPanel />
          </MemoryRouter>,
        );
      },
      title: "No released skills yet",
    },
    card: {
      render: renderSkillsRow,
      name: "tdd",
      badge: "Up to date",
      body: plainText(skillStateLine({ kind: "up-to-date" })),
      readAge: null,
    },
    reading: {
      render: () => {
        vi.stubGlobal(
          "fetch",
          vi.fn(() => new Promise<Response>(() => {})),
        );
        renderAtUrl(
          <SkillsView
            assignments={undefined}
            categoryNames={undefined}
            primitives={[TDD]}
            repos={[]}
            registryReady
            harness={{
              origin: "github.com/acme/harness",
              latestRelease: { known: true, version: "v1.4.0" },
            }}
            reads={[]}
            targets={[
              {
                pending: undefined,
                label: "",
                target: { kind: "global" },
                deployed: { status: "pending" },
                primitives: [],
                drift: driftViewModel({ data: { behind: [] }, isError: false }),
              },
            ]}
            failure={null}
            reading={false}
            onReread={() => {}}
            arrival={null}
            clone={{ kind: "checking" }}
            waiting={new Map()}
            onDeleted={() => {}}
          />,
          "/inventory/skills",
        );
      },
      name: "tdd",
    },
    columns: [
      "Select skills",
      "Name",
      "Status",
      "Description",
      "Category",
      "Targets",
      "Actions",
    ],
    off: ["Category"],
    actions: {
      render: renderSkillsRow,
      name: "tdd",
      destructive: ["Delete skill"],
      pane: true,
      write: null,
      item: { label: "Deploy skill", dialog: true, opensPane: true },
    },
  },
  {
    file: "prompts/prompts-view.tsx",
    name: "Prompts",
    leaves: promptsLeaves(),
    render: () => renderPrompts(() => ["pr-review"]),
    empty: {
      render: () => renderPrompts(() => []),
      title: "No released prompts yet",
    },
    // Only a badly named file has a card, and its badge is never in the row;
    // prompts-panel.test.tsx covers that card.
    card: null,
    reading: null,
    columns: ["Select prompts", "Name", "Description", "Category", "Actions"],
    off: ["Category"],
    // Copy prompt writes the clipboard, never the server, so no write is held.
    actions: {
      render: () => renderPrompts(() => ["pr-review"]),
      name: "pr-review",
      destructive: ["Delete prompt"],
      pane: true,
      write: null,
      item: { label: "Copy prompt", dialog: false, opensPane: false },
    },
  },
  {
    file: "registry/repositories-view.tsx",
    name: "Repositories",
    leaves: repositoriesLeaves(),
    render: () => {
      stubRegistry({ repos: [{ path: "/home/me/acme-web", status: "ready" }] });
      renderRepositories();
    },
    empty: {
      render: () => {
        stubRegistry({ repos: [] });
        renderRepositories();
      },
      title: "No repositories yet",
    },
    card: null,
    reading: null,
    columns: ["Repository", "Status", "Folder path", "GitHub", "Actions"],
    off: [],
    actions: {
      render: () => {
        stubRegistry({
          repos: [{ path: "/home/me/acme-web", status: "ready" }],
        });
        renderRepositories();
      },
      name: "…/me/acme-web",
      destructive: ["Unregister"],
      pane: false,
      write: null,
      item: { label: "Unregister", dialog: true, opensPane: false },
    },
  },
];

// The labels a danger button confirms.
const DESTRUCTIVE = /^(Remove|Delete|Unregister|Withdraw|Restore|Discard)\b/;

function expectDanger(controls: HTMLElement[], destructive: string[]) {
  const found = controls.filter((control) =>
    DESTRUCTIVE.test(control.textContent ?? ""),
  );
  expect(found.map((control) => control.textContent)).toEqual(
    destructive.map((label) => expect.stringMatching(new RegExp(`^${label}`))),
  );
  for (const control of found) expect(control).toHaveClass("text-red-11");
}

// The named row's Status cell, found by its column header.
async function statusCell(name: string): Promise<HTMLElement> {
  const grid = await screen.findByRole("grid");
  const row = (await within(grid).findAllByRole("row")).find((each) =>
    within(each)
      .queryAllByRole("gridcell")
      .some((cell) => cell.textContent === name),
  );
  if (row === undefined) throw new Error(`no row for ${name}`);
  const column = within(grid)
    .getAllByRole("columnheader")
    .findIndex((header) => /^Status/.test(header.textContent ?? ""));
  const cell = within(row).getAllByRole("gridcell")[column];
  if (cell === undefined) throw new Error("no Status cell");
  return cell;
}

// Badge first, then the body, then the read age last when known.
async function expectOneStatusCard(card: StatusCard) {
  const open = await screen.findByText((_, element) =>
    Boolean(
      element instanceof HTMLElement &&
        shownFloats().includes(element) &&
        element.textContent?.includes(card.body),
    ),
  );
  expect(shownFloats()).toHaveLength(1);
  const text = open.textContent ?? "";
  expect(text.startsWith(card.badge)).toBe(true);
  expect(text.indexOf(card.body)).toBeGreaterThanOrEqual(card.badge.length);
  if (card.readAge !== null) expect(text.endsWith(card.readAge)).toBe(true);
}

const SRC = import.meta.dirname;

const sources = sourceFileNames(SRC)
  .filter(
    (file) => /\.tsx?$/.test(file) && !/\.(test|stories)\.tsx?$/.test(file),
  )
  .sort()
  .map((file) => ({ file, text: readFileSync(join(SRC, file), "utf8") }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("every table screen", () => {
  it("is in the guard table", () => {
    const screens = sources
      .filter(
        ({ file, text }) =>
          !file.startsWith("ui/") && /<TableScreen\b/.test(text),
      )
      .map(({ file }) => file);

    expect(screens).toEqual(ON_TABLE_SCREEN.map((row) => row.file).sort());
  });

  // A table in a dialog is not a screen; a table in a panel is.
  it("puts a table in a panel only through TableScreen", () => {
    const byHand = sources
      .filter(
        ({ file, text }) =>
          !file.startsWith("ui/") &&
          /<Panel\b/.test(text) &&
          /<DataTable\b/.test(text),
      )
      .map(({ file }) => file);

    expect(byHand).toEqual([]);
  });

  // #1449: every table row and pane sub-list row opens its ⋮ through RowMenu.
  it("draws the row ⋮ trigger only in ui/row-menu", () => {
    const triggers = sources
      .filter(({ text }) => /\bEllipsisVertical\b/.test(text))
      .map(({ file }) => file);

    expect(triggers).toEqual(["ui/row-menu.tsx"]);
  });

  // #1458: one muted ink for an empty cell, whichever column holds it.
  it("draws the zero dash only in ui/no-value", () => {
    const dashes = sources
      .filter(({ text }) => />\s*—\s*<|["'`]—["'`]/.test(text))
      .map(({ file }) => file);

    expect(dashes).toEqual(["ui/no-value.tsx"]);
  });

  describe.each(ON_TABLE_SCREEN)("$file", (row) => {
    it("has one Re-read control in band 2 and one status region", async () => {
      row.render();

      expect(
        screen.getByRole("heading", { level: 1, name: row.name }),
      ).toBeInTheDocument();
      const reread = await screen.findByRole("button", {
        name: `Re-read ${row.name}`,
      });
      expect(reread.closest("[data-band='2']")).not.toBeNull();
      expect(
        screen
          .getAllByRole("status")
          .filter((region) => region.classList.contains("sr-only")),
      ).toHaveLength(1);
    });

    it("states an empty table with the shared empty state", async () => {
      row.empty.render();

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: row.empty.title,
        }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    });

    it("orders its columns checkbox, name, Status, secondary, GitHub, ⋮", async () => {
      (row.card?.render ?? row.render)();
      const shown = row.columns.filter((column) => !row.off.includes(column));

      const grid = await screen.findByRole("grid");
      const headers = within(grid).getAllByRole("columnheader");
      expect(
        headers.map((header) => header.textContent?.replace(/[↑↓]/g, "")),
      ).toEqual(shown);
      const name = shown.find((column) => !column.startsWith("Select"));
      expect(
        headers
          .filter((header) => header.style.width === "")
          .map((header) => header.textContent?.replace(/[↑↓]/g, ""))
          .filter((column) => !column?.startsWith("Select")),
      ).toEqual([name]);
    });

    it.runIf(row.off.length > 0)(
      "shows a column that starts off in its place once Display switches it on",
      async () => {
        (row.card?.render ?? row.render)();
        const grid = await screen.findByRole("grid");

        for (const column of row.off) {
          await userEvent.click(
            screen.getByRole("button", { name: /^Display/ }),
          );
          await userEvent.click(
            await screen.findByRole("menuitemcheckbox", { name: column }),
          );
          await userEvent.keyboard("{Escape}");
        }

        expect(
          within(grid)
            .getAllByRole("columnheader")
            .map((header) => header.textContent?.replace(/[↑↓]/g, "")),
        ).toEqual(row.columns);
      },
    );

    it("spins Re-read while a pressed re-read runs", async () => {
      row.render();
      const reread = await screen.findByRole("button", {
        name: `Re-read ${row.name}`,
      });
      await waitFor(() => expect(reread).not.toHaveAttribute("aria-busy"));
      vi.stubGlobal(
        "fetch",
        vi.fn(() => new Promise<Response>(() => {})),
      );

      await userEvent.click(reread);

      await waitFor(() => expect(reread).toHaveAttribute("aria-busy", "true"));
    });
  });

  describe.each(ON_TABLE_SCREEN)("$file rows", ({ leaves }) => {
    it("hands focus to the row now in a left row's place", async () => {
      const { queryClient } = leaves.render();
      const grid = await screen.findByRole("grid");
      const [name] = await within(grid).findAllByText(leaves.first);
      const row = htmlElement(name?.closest("tr"));
      // Escape hands focus back to ⋮, in the row about to leave.
      await userEvent.click(
        within(row).getByRole("button", { name: /^Actions for / }),
      );
      await userEvent.keyboard("{Escape}");
      await waitFor(() =>
        expect(
          within(row).getByRole("button", { name: /^Actions for / }),
        ).toHaveFocus(),
      );

      leaves.drop();
      // Not awaited: a read that never answers would hold the test.
      act(() => {
        void queryClient.invalidateQueries();
      });

      await waitFor(() => expect(row).not.toBeInTheDocument());
      const now = screen.getByRole("grid");
      expect(now).toHaveFocus();
      expect(
        document.getElementById(
          now.getAttribute("aria-activedescendant") ?? "",
        ),
      ).toHaveTextContent(leaves.next);
    });
  });

  describe.each(ON_TABLE_SCREEN)("$file row actions", ({ actions }) => {
    const findRow = async () => {
      const [name] = await within(
        await screen.findByRole("grid"),
      ).findAllByText(actions.name);
      return htmlElement(name?.closest("tr"));
    };

    it("hands focus to the pane, or back to ⋮, once a ⋮ item's dialog closes", async () => {
      actions.render();
      const trigger = within(await findRow()).getByRole("button", {
        name: /^Actions for /,
      });

      await userEvent.click(trigger);
      await userEvent.click(
        await screen.findByRole("menuitem", { name: actions.item.label }),
      );
      if (actions.item.dialog) {
        await screen.findByRole("dialog");
        await userEvent.keyboard("{Escape}");
        await waitFor(() =>
          expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
        );
      }

      await waitFor(() => {
        if (actions.item.opensPane) {
          expect(screen.getByRole("complementary")).toContainElement(
            htmlElement(document.activeElement),
          );
        } else {
          expect(trigger).toHaveFocus();
        }
      });
    });

    // #1485: the foot's danger items sit behind its ⋯, never as buttons.
    it("marks every destructive ⋮ and foot item danger", async () => {
      actions.render();
      const row = await findRow();

      await userEvent.click(
        within(row).getByRole("button", { name: /^Actions for / }),
      );
      expectDanger(
        within(await screen.findByRole("menu")).getAllByRole("menuitem"),
        actions.destructive,
      );
      await userEvent.keyboard("{Escape}");

      if (!actions.pane) return;
      await userEvent.click(
        htmlElement(within(row).getAllByRole("gridcell")[0]),
      );
      const aside = await screen.findByRole("complementary");
      const pane = within(aside);
      expect(
        pane
          .getAllByRole("button")
          .filter((button) => DESTRUCTIVE.test(button.textContent ?? "")),
      ).toEqual([]);
      if (actions.destructive.length === 0) return;
      await userEvent.click(
        pane.getByRole("button", {
          // The pane's own ⋯, not a sub-list row's ⋮.
          name: `Actions for ${aside.getAttribute("aria-label")?.replace(/ detail$/, "")}`,
        }),
      );
      expectDanger(
        within(await screen.findByRole("menu")).getAllByRole("menuitem"),
        actions.destructive,
      );
    });
  });

  const writes = ON_TABLE_SCREEN.flatMap(({ file, name, actions }) =>
    actions.write === null
      ? []
      : [{ file, screenName: name, ...actions.write }],
  );
  type Write = (typeof writes)[number];

  const rowOf = (write: Write) =>
    htmlElement(
      within(screen.getByRole("grid"))
        .getAllByText(write.name)[0]
        ?.closest("tr"),
    );
  const menuOf = (write: Write) =>
    within(rowOf(write)).getByRole("button", { name: /^Actions for / });
  // Writes are held once the screen's own reads have landed.
  const readyToWrite = async (write: Write) => {
    write.render();
    await within(await screen.findByRole("grid")).findAllByText(write.name);
    const reread = screen.getByRole("button", {
      name: `Re-read ${write.screenName}`,
    });
    await waitFor(() => expect(reread).not.toHaveAttribute("aria-busy"));
    return holdWrites();
  };

  // A busy write shows its spinner in the control that started it.
  describe.each(writes)("$file direct write", (write) => {
    it("spins the row's ⋮ while a write its ⋮ started runs", async () => {
      await readyToWrite(write);

      await userEvent.click(menuOf(write));
      await userEvent.click(
        await screen.findByRole("menuitem", { name: write.item }),
      );

      await waitFor(() =>
        expect(menuOf(write)).toHaveAttribute("aria-busy", "true"),
      );
    });

    it("pulses the row's status dot and band 2's dot while the write runs, until it settles", async () => {
      const release = await readyToWrite(write);
      const pulsing = () =>
        Array.from(
          document.querySelectorAll('[data-motion="write-pulse"]'),
          (dot) =>
            dot.closest('[data-band="2"]') !== null
              ? "band"
              : dot.closest("tr") === rowOf(write)
                ? "row"
                : "other",
        );
      expect(pulsing()).toEqual([]);

      await userEvent.click(menuOf(write));
      await userEvent.click(
        await screen.findByRole("menuitem", { name: write.item }),
      );

      await waitFor(() => expect(pulsing()).toEqual(["band", "row"]));
      release();
      await waitFor(() => expect(pulsing()).toEqual([]));
    });
  });

  // #1448 G2: focus stays visible on the control that started the write.
  describe.each(writes.filter((write) => write.staysOnMenu))(
    "$file direct write from ⋮",
    (write) => {
      it("leaves focus on ⋮ once the write settles", async () => {
        const release = await readyToWrite(write);
        await userEvent.click(menuOf(write));
        await userEvent.click(
          await screen.findByRole("menuitem", { name: write.item }),
        );
        await waitFor(() =>
          expect(menuOf(write)).toHaveAttribute("aria-busy", "true"),
        );

        release();

        await waitFor(() =>
          expect(menuOf(write)).not.toHaveAttribute("aria-busy"),
        );
        expect(menuOf(write)).toHaveFocus();
      });
    },
  );

  describe.each(writes.filter((write) => write.foot))(
    "$file direct write from the pane foot",
    (write) => {
      it("spins the pressed foot button and keeps focus on it", async () => {
        await readyToWrite(write);
        await userEvent.click(
          htmlElement(within(rowOf(write)).getAllByRole("gridcell")[0]),
        );
        const pane = await screen.findByRole("complementary");

        await userEvent.click(
          within(pane).getByRole("button", { name: write.item }),
        );

        await waitFor(() =>
          expect(document.activeElement).toHaveAttribute("aria-busy", "true"),
        );
        expect(pane).toContainElement(htmlElement(document.activeElement));
      });
    },
  );

  // #1458: mark, name, machine value, ⋮; the GitHub page is a ⋮ item.
  describe.each(PANE_SUB_LISTS)("$file pane sub-list", (subList) => {
    it("counts its rows and reads each as mark, name, machine value, ⋮", async () => {
      subList.render();
      const [name] = await within(
        await screen.findByRole("grid"),
      ).findAllByText(subList.row);
      await userEvent.click(
        htmlElement(
          within(htmlElement(name?.closest("tr"))).getAllByRole("gridcell")[0],
        ),
      );
      const pane = await screen.findByRole("complementary");

      const heading = await within(pane).findByRole("heading", {
        level: 3,
        name: subList.heading,
      });
      const row = within(htmlElement(heading.closest("section")))
        .getAllByRole("listitem")
        .find((item) => item.textContent?.includes(subList.item));
      if (row === undefined) throw new Error(`no row ${subList.item}`);
      const parts = [
        await within(row).findByRole("img"),
        within(row).getByText(subList.item),
        within(row).getByText(subList.value),
        within(row).getByRole("button", {
          name: `Actions for ${subList.item}`,
        }),
      ];
      expect(row.children).toHaveLength(parts.length);
      parts.forEach((part, index) => {
        expect(row.children[index]).toContainElement(part);
      });
      expect(within(row).getByText(subList.value)).toHaveClass("font-mono");
      expect(within(row).queryByRole("link")).toBeNull();

      // #1452: a destructive item stays danger in the sub-list's ⋮ too.
      await userEvent.click(htmlElement(parts[3]));
      expectDanger(await screen.findAllByRole("menuitem"), subList.destructive);

      if (subList.githubItem === null) return;
      expect(
        await screen.findByRole("menuitem", { name: subList.githubItem }),
      ).toHaveAttribute("href");
    });
  });

  const carded = ON_TABLE_SCREEN.flatMap(({ file, card }) =>
    card === null ? [] : [{ file, card }],
  );

  describe.each(carded)("$file Status card", ({ card }) => {
    it("opens to the pointer: badge, body, then read age", async () => {
      card.render();

      await hoverOpen(
        await within(await screen.findByRole("grid")).findByText(card.badge),
      );

      await expectOneStatusCard(card);
    });

    it("opens alone on the keyboard's active row", async () => {
      card.render();
      const grid = await screen.findByRole("grid");
      await within(grid).findByText(card.badge);

      focusByKeyboard(grid);

      await expectOneStatusCard(card);
    });

    it("ends every sentence in a full stop, the read age aside", async () => {
      card.render();
      await hoverOpen(
        await within(await screen.findByRole("grid")).findByText(card.badge),
      );
      await expectOneStatusCard(card);

      const sentences = [...(shownFloats()[0]?.querySelectorAll("p") ?? [])]
        .map((line) => line.textContent ?? "")
        .filter((line) => line !== card.readAge);
      expect(sentences.length).toBeGreaterThan(0);
      for (const line of sentences) expect(line).toMatch(/\.$/);
    });

    it("reveals a shortened name through the tooltip, not a native title", async () => {
      measureAs(300, 100);
      card.render();

      const name = await within(await screen.findByRole("grid")).findByText(
        card.name,
      );
      await hoverOpen(name);

      expect(
        await screen.findByRole("tooltip", { hidden: true }),
      ).toHaveTextContent(card.name);
      expect(name).not.toHaveAttribute("title");
    });
  });

  const reading = ON_TABLE_SCREEN.flatMap(({ file, reading }) =>
    reading === null ? [] : [{ file, reading }],
  );

  describe.each(reading)("$file Status cell", ({ reading }) => {
    it("marks a status still being read as busy, with a skeleton past 1.3 s", async () => {
      fakeTimeouts();
      reading.render();
      const status = await statusCell(reading.name);

      expect(status.querySelector("[aria-busy='true']")).not.toBeNull();
      expect(status.querySelector(".skeleton-shimmer")).toBeNull();
      passTime(1500);
      expect(status.querySelector(".skeleton-shimmer")).not.toBeNull();
    });
  });
});
