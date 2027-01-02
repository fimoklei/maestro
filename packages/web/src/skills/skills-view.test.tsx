import type {
  InventorySkill,
  ReadDriftEntry,
  ReleaseHead,
} from "@maestro/core";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAnswer } from "../deploy-state/deploy-state-test-helpers";
import { driftViewModel } from "../drift/drift-view-model";
import type { DeploymentTarget } from "../inventory/deployed-rollup";
import { INVENTORY_VIEWS } from "../inventory/inventory-views";
import type { SkillState } from "../inventory/skill-status";
import type { RemoveCheckAnswer } from "../server-answer-test-helpers";
import {
  chooseDeployTarget,
  expectTooltipCause,
  floatHolding,
  hoverOpen,
  htmlElement,
  jsonResponse,
  measureAs,
  openFootMenu,
  readyView,
  renderAtUrl,
  rowNamed,
  searchMarks,
  sentence,
  stubBandWidths,
  stubResizeObserver,
  stubResponse,
} from "../test-utils";
import { ofTotal } from "../ui/band-copy";
import { plainText } from "../ui/phrase";
import { deployedToLine, skillStateLine } from "./skills-copy";
import { SkillsView } from "./skills-view";

const grid = () => screen.getByRole("grid", { name: "Skills table" });

// Column order: bulk checkbox, Name, Description, Status, Targets, ⋮.
// The Status cell and the Targets cell beside its secondary columns.
const statusAndReach = (name: string) => {
  const cells = cellsOf(name);
  return [cells[2], cells[4]];
};

function cellsOf(name: string): string[] {
  const row = within(grid())
    .getAllByRole("row")
    .find((candidate) =>
      within(candidate)
        .queryAllByRole("gridcell")
        .some((cell) => cell.textContent === name),
    );
  if (row === undefined) throw new Error(`no row for ${name}`);
  return within(row)
    .getAllByRole("gridcell")
    .map((cell) => cell.textContent ?? "");
}

function dataRowNames(): string[] {
  const [, ...bodyRows] = within(grid()).getAllByRole("row");
  return bodyRows.map(
    (row) => within(row).getAllByRole("gridcell")[1]?.textContent ?? "",
  );
}

const ranDrift = (behind: ReadDriftEntry[]) =>
  driftViewModel({ data: { behind }, isError: false });

const deployedTo = (
  names: string[],
  behind: ReadDriftEntry[] = [],
): DeploymentTarget => ({
  pending: undefined,
  label: "",
  target: { kind: "global" },
  deployed: readyView(names),
  primitives: names.map((name) => ({
    type: "skill" as const,
    name,
    version: "v1.0.0",
  })),
  drift: ranDrift(behind),
});

const tddBehind: ReadDriftEntry = {
  name: "tdd",
  current: "v1.0.0",
  latest: "v1.1.0",
  reading: "behind",
};

const primitives: InventorySkill[] = [
  {
    type: "skill",
    name: "tdd",
    path: ".apm/skills/tdd",
    pendingRelease: null,
    description: "Test-driven development.",
  },
  {
    type: "skill",
    name: "caveman",
    path: ".apm/skills/caveman",
    pendingRelease: null,
    description: "Terse mode.",
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function stubPendingFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
}

type Props = ComponentProps<typeof SkillsView>;

const baseProps: Props = {
  assignments: undefined,
  categoryNames: undefined,
  primitives,
  repos: [],
  registryReady: true,
  harness: {
    origin: "github.com/acme/harness",
    github: { kind: "link", url: "https://github.com/acme/harness" },
    latestRelease: { known: true, version: "v1.4.0" },
  },
  reads: [],
  targets: [],
  failure: null,
  reading: false,
  onReread: () => {},
  arrival: null,
  clone: { kind: "checking" },
  waiting: new Map(),
  onDeleted: () => {},
};

function renderView(props: Partial<Props> = {}) {
  return renderAtUrl(<SkillsView {...baseProps} {...props} />, "/");
}

async function openRow(name: string) {
  await userEvent.click(screen.getByRole("gridcell", { name }));
}

describe("SkillsView — the table", () => {
  it("renders skills in a grid with one meaning per column", () => {
    stubPendingFetch();
    renderView({ repos: [{ path: "/projects/alpha" }] });

    for (const header of ["Name", "Description", "Status", "Targets"]) {
      expect(
        within(grid()).getByRole("columnheader", { name: new RegExp(header) }),
      ).toBeInTheDocument();
    }
    expect(screen.getByRole("gridcell", { name: "tdd" })).toBeInTheDocument();
    expect(
      screen.getByRole("gridcell", { name: "Test-driven development." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("gridcell", { name: "caveman" }),
    ).toBeInTheDocument();
  });

  it("reveals a shortened skill name through the tooltip, said once", async () => {
    measureAs(300, 100);
    stubPendingFetch();
    renderView();

    await hoverOpen(within(grid()).getByText("caveman"));

    expect(
      await screen.findByRole("tooltip", { hidden: true }),
    ).toHaveTextContent("caveman");
    expect(
      screen.getByRole("gridcell", { name: "caveman" }),
    ).toBeInTheDocument();
  });

  it("shows one status badge, the worst reading, and the reach as a number", () => {
    stubPendingFetch();
    // tdd is deployed to two targets (one behind); caveman reaches none.
    renderView({
      targets: [deployedTo(["tdd"]), deployedTo(["tdd"], [tddBehind])],
    });

    expect(statusAndReach("tdd")).toEqual(["Behind", "2"]);
    expect(statusAndReach("caveman")).toEqual(["Not deployed", "—"]);
  });

  it("reads Up to date for a skill whose every target is clean", () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    expect(statusAndReach("tdd")).toEqual(["Up to date", "1"]);
  });

  it("shows no status while a target's deploy-state is still being read", () => {
    stubPendingFetch();
    renderView({
      targets: [
        deployedTo(["tdd"]),
        {
          pending: undefined,
          label: "",
          target: { kind: "repo", repoPath: "/dev/unread" },
          deployed: { status: "pending" },
          primitives: [],
          drift: ranDrift([]),
        },
      ],
    });

    // Never a definite "Not deployed" before every read has answered.
    expect(screen.queryByText("Not deployed")).not.toBeInTheDocument();
    expect(cellsOf("tdd")[2]).toBe("");
  });

  it("keeps deploy out of the rows: a row's one control is its ⋮ menu", () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    expect(
      within(grid())
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(
      expect.arrayContaining(["Actions for tdd", "Actions for caveman"]),
    );
    expect(
      within(grid()).queryByRole("button", { name: /deploy/i }),
    ).not.toBeInTheDocument();
  });

  it("leaves the empty-registry hint to the deploy controls that need it", () => {
    stubPendingFetch();
    renderView();

    expect(screen.queryByText(/no repositories registered/i)).toBeNull();
  });

  it("hides the hint once a repo is registered", () => {
    stubPendingFetch();
    renderView({ repos: [{ path: "/projects/alpha" }] });

    expect(
      screen.queryByText(/no repositories registered\./i),
    ).not.toBeInTheDocument();
  });

  it("shows the explicit empty state instead of a blank table", async () => {
    const onOpenHarness = vi.fn();
    renderView({ primitives: [], onOpenHarness });

    expect(
      screen.getByRole("heading", { level: 2, name: "No released skills yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Select Import skills on the Harness screen to add skills to the Harness.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Open Harness" }));
    expect(onOpenHarness).toHaveBeenCalledOnce();
  });

  // One notice per band: the failure blocks most, so it stands alone.
  it("shows the read failure alone when the empty state also applies", () => {
    renderView({
      primitives: [],
      onOpenHarness: vi.fn(),
      failure: {
        level: "error",
        label: "Couldn't read the Inventory",
        message: "Select Re-read Skills to try again.",
      },
    });

    expect(screen.getByText("Couldn't read the Inventory")).toBeInTheDocument();
    expect(
      screen.queryByText("No released skills yet"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open Harness" }),
    ).not.toBeInTheDocument();
  });
});

describe("SkillsView — band 2", () => {
  it("narrows the table to skills whose name matches the search text", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "cave",
    );

    expect(
      screen.getByRole("gridcell", { name: "caveman" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("gridcell", { name: "tdd" }),
    ).not.toBeInTheDocument();
  });

  it("finds a skill by a word from its description or its category", async () => {
    stubPendingFetch();
    renderView({
      assignments: [{ type: "skill", name: "tdd", category: "Planning" }],
      categoryNames: ["Planning"],
    });
    const search = screen.getByRole("searchbox", { name: "Search Skills" });

    await userEvent.type(search, "terse");
    expect(
      within(grid()).getByRole("gridcell", { name: "caveman" }),
    ).toBeInTheDocument();
    expect(within(grid()).queryByRole("gridcell", { name: "tdd" })).toBeNull();

    await userEvent.clear(search);
    await userEvent.type(search, "planning");
    expect(
      within(grid()).getByRole("gridcell", { name: "tdd" }),
    ).toBeInTheDocument();
    expect(
      within(grid()).queryByRole("gridcell", { name: "caveman" }),
    ).toBeNull();
  });

  it("finds a skill by its description while Display hides Description", async () => {
    stubPendingFetch();
    renderView();
    await userEvent.click(screen.getByRole("button", { name: "Display" }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", { name: "Description" }),
    );
    await userEvent.keyboard("{Escape}");

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "terse",
    );

    expect(dataRowNames()).toEqual(["caveman"]);
  });

  it("tells the user when the search matches no skills", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "zzz",
    );

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "No skills match the search",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Clear the search box to see every skill."),
    ).toBeInTheDocument();
    expect(screen.getByText("0 of 2")).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("filters by status and counts each status chosen", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"], [tddBehind])] });

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", { name: "Behind" }),
    );
    await userEvent.keyboard("{Escape}");

    expect(
      screen.getByRole("button", { name: "Filter, 1 active" }),
    ).toBeInTheDocument();
    expect(dataRowNames()).toEqual(["tdd"]);
  });

  it("filters by Local edits, the reading an edited copy gives its row", async () => {
    stubPendingFetch();
    const edited = deployedTo(["tdd", "caveman"]);
    edited.primitives = [
      {
        type: "skill",
        name: "tdd",
        version: "v1.0.0",
        copy: "local-edits",
      },
      {
        type: "skill",
        name: "caveman",
        version: "v1.0.0",
      },
    ];
    renderView({ targets: [edited] });

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", { name: "Local edits" }),
    );
    await userEvent.keyboard("{Escape}");

    expect(dataRowNames()).toEqual(["tdd"]);
  });

  it("filters by Edits in your clone, the reading a copy the Harness holds gives its row", async () => {
    stubPendingFetch();
    const held = deployedTo(["tdd", "caveman"]);
    held.primitives = [
      {
        type: "skill",
        name: "tdd",
        version: "v1.0.0",
        copy: "edits-in-harness",
      },
      {
        type: "skill",
        name: "caveman",
        version: "v1.0.0",
      },
    ];
    renderView({ targets: [held] });

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", {
        name: "Edits in your clone",
      }),
    );
    await userEvent.keyboard("{Escape}");

    expect(dataRowNames()).toEqual(["tdd"]);
  });

  it("says why no row shows when the filters hide every skill", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", { name: "Behind" }),
    );
    await userEvent.keyboard("{Escape}");

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "No skills match the filters",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Clear filters to show the skills."),
    ).toBeInTheDocument();
    expect(screen.getByText("0 of 2")).toBeInTheDocument();

    // #1436: the empty state carries the way back to every skill.
    await userEvent.click(
      screen.getByRole("button", { name: "Clear filters" }),
    );
    expect(dataRowNames()).toEqual(["tdd", "caveman"]);
    expect(screen.getByRole("button", { name: "Filter" })).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("switches a column off and on from Display", async () => {
    stubPendingFetch();
    renderView();
    const toggleDescription = async () => {
      await userEvent.click(screen.getByRole("button", { name: "Display" }));
      await userEvent.click(
        await screen.findByRole("menuitemcheckbox", { name: "Description" }),
      );
      await userEvent.keyboard("{Escape}");
    };

    await toggleDescription();
    expect(
      within(grid()).queryByRole("columnheader", { name: "Description" }),
    ).not.toBeInTheDocument();

    await toggleDescription();
    expect(
      within(grid()).getByRole("columnheader", { name: "Description" }),
    ).toBeInTheDocument();
  });

  it("groups the rows by status from Display, worst group first", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"], [tddBehind])] });

    await userEvent.click(screen.getByRole("button", { name: "Display" }));
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Status" }),
    );
    await userEvent.keyboard("{Escape}");

    const rows = within(grid()).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      "Behind 1",
      expect.stringContaining("tdd"),
      "Not deployed 1",
      expect.stringContaining("caveman"),
    ]);
  });

  it("offers no type grouping, Type column or Type filter on Skills", async () => {
    stubPendingFetch();
    renderView();

    expect(
      within(grid()).queryByRole("columnheader", { name: /^Type$/ }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Display" }));
    expect(
      screen.queryByRole("menuitemradio", { name: "Type" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole("menuitemradio", { name: "Status" }),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(
      screen.queryByRole("menuitemradio", { name: "Type" }),
    ).not.toBeInTheDocument();
  });

  it("names the view Skills in its heading, re-read control and table", () => {
    stubPendingFetch();
    renderView();

    expect(screen.getByRole("heading", { name: "Skills" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Re-read Skills" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("searchbox", { name: "Search Skills" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("grid", { name: "Skills table" }),
    ).toBeInTheDocument();
  });

  it("keeps Filter and Display focusable but unavailable while no skill is read", () => {
    renderView({ primitives: undefined });

    for (const name of ["Filter", "Display"]) {
      expectTooltipCause(screen.getByRole("button", { name }), "Not read yet");
    }
  });

  it("gives Filter and Display the empty state's heading when there are no skills", () => {
    renderView({ primitives: [] });

    for (const name of ["Filter", "Display"]) {
      expectTooltipCause(
        screen.getByRole("button", { name }),
        "No released skills yet",
      );
    }
  });

  it("re-reads Skills from its icon-only control", async () => {
    const onReread = vi.fn();
    stubPendingFetch();
    renderView({ onReread });

    await userEvent.click(
      screen.getByRole("button", { name: "Re-read Skills" }),
    );

    expect(onReread).toHaveBeenCalledOnce();
  });
});

describe("SkillsView — search highlight", () => {
  const search = () => screen.getByRole("searchbox", { name: "Search Skills" });

  it("marks the matched part of a name, which still reads as one word", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.type(search(), "cave");

    expect(
      within(grid()).getByRole("gridcell", { name: "caveman" }),
    ).toBeInTheDocument();
    expect(searchMarks(rowNamed(grid(), "caveman"))).toEqual(["cave"]);
  });

  it("dims the rest of a name around its match, and leaves a name without a match as it reads", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.type(search(), "cave");
    const mark = rowNamed(grid(), "caveman").querySelector(
      "[data-search-match]",
    );
    expect(mark).toHaveClass("font-medium", "text-gray-12");
    expect(mark?.parentElement).toHaveClass("text-gray-11");
    expect(mark?.parentElement).not.toHaveClass("font-medium");

    await userEvent.clear(search());
    await userEvent.type(search(), "terse");
    expect(
      within(rowNamed(grid(), "caveman")).getByText("caveman"),
    ).toHaveClass("font-medium", "text-gray-12");
  });

  it("marks the matched words in Description and Category", async () => {
    stubPendingFetch();
    renderView({
      assignments: [{ type: "skill", name: "tdd", category: "Planning" }],
      categoryNames: ["Planning"],
    });
    await userEvent.click(screen.getByRole("button", { name: "Display" }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", { name: "Category" }),
    );
    await userEvent.keyboard("{Escape}");

    await userEvent.type(search(), "development planning");

    expect(searchMarks(rowNamed(grid(), "tdd"))).toEqual([
      "development",
      "Planning",
    ]);
  });

  it("shows a long description from a few words before its match while the box holds text", async () => {
    stubPendingFetch();
    const description = "Use whenever a commit is about to be made.";
    renderView({
      primitives: [
        {
          type: "skill",
          name: "workflow-commit",
          path: ".apm/skills/workflow-commit",
          pendingRelease: null,
          description,
        },
      ],
    });

    await userEvent.type(search(), "made");
    expect(cellsOf("workflow-commit")).toContain("…about to be made.");

    await userEvent.clear(search());
    expect(cellsOf("workflow-commit")).toContain(description);
    expect(searchMarks(rowNamed(grid(), "workflow-commit"))).toEqual([]);
  });

  it("shows a row that matched only in a column Display hides without a mark", async () => {
    stubPendingFetch();
    renderView();
    await userEvent.click(screen.getByRole("button", { name: "Display" }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", { name: "Description" }),
    );
    await userEvent.keyboard("{Escape}");

    await userEvent.type(search(), "terse");

    expect(searchMarks(rowNamed(grid(), "caveman"))).toEqual([]);
  });
});

describe("SkillsView — band 2 facts", () => {
  const band2 = () =>
    htmlElement(
      screen
        .getByRole("button", { name: "Re-read Skills" })
        .closest("[data-band='2']"),
    );
  // Each fact as `label value`, in reading order.
  const facts = () =>
    Array.from(band2().querySelectorAll("dl > div"))
      .filter((fact) => !fact.closest("[inert]"))
      .map(
        (fact) =>
          `${fact.querySelector("dt")?.textContent} ${fact.querySelector("dd")?.textContent}`,
      );
  const NOW = new Date("2026-10-10T12:00:00.000Z");
  const minutesAgo = (minutes: number) => NOW.getTime() - minutes * 60_000;

  it("reads Origin, Release, Skills and Read, with Origin linked to the Harness on GitHub", () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    stubPendingFetch();
    renderView({ reads: [{ at: minutesAgo(4), failed: false }] });

    expect(facts()).toEqual([
      "Origin acme/harness",
      "Release v1.4.0",
      "Skills 2",
    ]);
    expect(
      within(band2()).getByRole("link", { name: "acme/harness on GitHub" }),
    ).toHaveAttribute("href", "https://github.com/acme/harness");
    expect(within(band2()).getByText("4 min ago")).toBeInTheDocument();
    // The count left band 1, which keeps the title alone.
    expect(screen.queryByText("2 skills")).not.toBeInTheDocument();
  });

  it("marks the Skills count with the icon the sidebar shows", () => {
    stubPendingFetch();
    renderView();
    const sidebar = INVENTORY_VIEWS.find((view) => view.type === "skill");
    const { container } = render(sidebar?.icon);

    expect(
      within(band2()).getByText("Skills").querySelector("svg")?.outerHTML,
    ).toBe(container.innerHTML);
  });

  it("counts the skills a search leaves as X of N", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "cave",
    );

    expect(facts()).toContain("Skills 1 of 2");
  });

  it("reads Unknown for an unreadable Harness and for releases not read, and Not released yet where it has no release", () => {
    stubPendingFetch();
    const view = renderView({ harness: null });
    expect(facts()).toEqual(["Origin Unknown", "Release Unknown", "Skills 2"]);

    view.rerender(
      <SkillsView
        {...baseProps}
        harness={{
          origin: "github.com/acme/harness",
          latestRelease: { known: true, version: null },
        }}
      />,
    );
    expect(facts()).toEqual([
      "Origin acme/harness",
      "Release Not released yet",
      "Skills 2",
    ]);

    view.rerender(
      <SkillsView
        {...baseProps}
        harness={{
          origin: "github.com/acme/harness",
          latestRelease: { known: false },
        }}
      />,
    );
    expect(facts()).toEqual([
      "Origin acme/harness",
      "Release Unknown",
      "Skills 2",
    ]);
  });

  it("drops Origin, then Release, then Skills on a narrow band; Read stays", () => {
    stubPendingFetch();
    stubBandWidths({
      dot: 10,
      status: 60,
      separator: 1,
      controls: 30,
      "fact-labelled": 100,
      "fact-bare": 100,
      "search-field": 240,
      "search-icon": 32,
    });
    const reportWidth = stubResizeObserver();
    renderView();
    const labels = () => facts().map((fact) => fact.split(" ")[0]);

    act(() => reportWidth(700));
    expect(labels()).toEqual(["Origin", "Release", "Skills"]);
    act(() => reportWidth(550));
    expect(labels()).toEqual(["Release", "Skills"]);
    act(() => reportWidth(450));
    expect(labels()).toEqual(["Skills"]);
    act(() => reportWidth(400));
    expect(labels()).toEqual([]);
    expect(within(band2()).getAllByText("Not read yet")[0]).toBeInTheDocument();
  });

  describe("Read", () => {
    const read = (reads: Props["reads"]) => {
      vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
      stubPendingFetch();
      renderView({ reads });
      return within(band2());
    };

    it("dates the oldest of the skills read and the target reads", () => {
      expect(
        read([
          { at: minutesAgo(2), failed: false },
          { at: minutesAgo(9), failed: false },
          { at: minutesAgo(5), failed: false },
        ]).getByText("9 min ago"),
      ).toBeInTheDocument();
    });

    it("says Not read yet while any reading has not answered", () => {
      expect(
        read([
          { at: minutesAgo(2), failed: false },
          { at: null, failed: false },
        ]).getByText("Not read yet"),
      ).toBeInTheDocument();
    });

    it("says Read failed — never read where a failed reading never answered", () => {
      expect(
        read([
          { at: minutesAgo(2), failed: false },
          { at: null, failed: true },
        ]).getByText("Read failed"),
      ).toBeInTheDocument();
    });

    it("dates a failed reading's last answer", () => {
      expect(
        read([
          { at: minutesAgo(2), failed: false },
          { at: minutesAgo(30), failed: true },
        ]).getByText("last read 30 min ago"),
      ).toBeInTheDocument();
    });
  });
});

describe("SkillsView — sorting", () => {
  it("sorts Edits in your clone above Up to date by the reading order, not by family", async () => {
    stubPendingFetch();
    const held = deployedTo(["tdd", "caveman"]);
    held.primitives = [
      { type: "skill", name: "tdd", version: "v1.0.0" },
      {
        type: "skill",
        name: "caveman",
        version: "v1.0.0",
        copy: "edits-in-harness",
      },
    ];
    renderView({ targets: [held] });

    const statusHeader = within(grid()).getByRole("columnheader", {
      name: /status/i,
    });
    await userEvent.click(within(statusHeader).getByRole("button"));

    expect(dataRowNames()).toEqual(["caveman", "tdd"]);
    expect(statusAndReach("caveman")[0]).toContain("Edits in your clone");
  });

  it("sorts by name and shows the active sort when the header is clicked", async () => {
    stubPendingFetch();
    renderView();

    // Loaded order until the user asks for a sort.
    expect(dataRowNames()).toEqual(["tdd", "caveman"]);

    const nameHeader = within(grid()).getByRole("columnheader", {
      name: /name/i,
    });
    await userEvent.click(within(nameHeader).getByRole("button"));

    expect(dataRowNames()).toEqual(["caveman", "tdd"]);
    expect(nameHeader).toHaveAttribute("aria-sort", "ascending");

    await userEvent.click(within(nameHeader).getByRole("button"));

    expect(dataRowNames()).toEqual(["tdd", "caveman"]);
    expect(nameHeader).toHaveAttribute("aria-sort", "descending");
  });

  it("puts the skill with the fewest targets first when Targets is clicked", async () => {
    stubPendingFetch();
    renderView({
      targets: [deployedTo(["tdd", "caveman"]), deployedTo(["tdd"])],
    });
    expect(dataRowNames()).toEqual(["tdd", "caveman"]);

    const targetsHeader = within(grid()).getByRole("columnheader", {
      name: /targets/i,
    });
    await userEvent.click(within(targetsHeader).getByRole("button"));

    expect(dataRowNames()).toEqual(["caveman", "tdd"]);
    expect(targetsHeader).toHaveAttribute("aria-sort", "ascending");
  });

  it("sorts the narrowed subset, not the whole inventory", async () => {
    stubPendingFetch();
    const many: InventorySkill[] = [
      {
        type: "skill",
        name: "search-a",
        path: ".apm/skills/search-a",
        pendingRelease: null,
        description: "A.",
      },
      {
        type: "skill",
        name: "unrelated",
        path: ".apm/skills/unrelated",
        pendingRelease: null,
        description: "Z.",
      },
      {
        type: "skill",
        name: "search-c",
        path: ".apm/skills/search-c",
        pendingRelease: null,
        description: "C.",
      },
      {
        type: "skill",
        name: "search-b",
        path: ".apm/skills/search-b",
        pendingRelease: null,
        description: "B.",
      },
    ];
    renderView({ primitives: many });

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "search",
    );
    await userEvent.click(
      within(
        within(grid()).getByRole("columnheader", { name: /name/i }),
      ).getByRole("button"),
    );

    expect(dataRowNames()).toEqual(["search-a", "search-b", "search-c"]);
  });

  const reviews: InventorySkill[] = [
    {
      type: "skill",
      name: "pre-review",
      path: ".apm/skills/pre-review",
      pendingRelease: null,
      description: "Short.",
    },
    {
      type: "skill",
      name: "review-all",
      path: ".apm/skills/review-all",
      pendingRelease: null,
      description: "Short.",
    },
  ];
  const nameHeader = () =>
    within(grid()).getByRole("columnheader", { name: /name/i });

  it("puts the best match first inside each Display group while searching", async () => {
    stubPendingFetch();
    renderView({ primitives: reviews });
    await userEvent.click(screen.getByRole("button", { name: "Display" }));
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Status" }),
    );
    await userEvent.keyboard("{Escape}");

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "review",
    );

    const rows = within(grid()).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      "Not deployed 2",
      expect.stringContaining("review-all"),
      expect.stringContaining("pre-review"),
    ]);
  });

  it("shows no sort arrow while searching, and brings the sort back once the search box is empty", async () => {
    stubPendingFetch();
    renderView({ primitives: reviews });
    await userEvent.click(within(nameHeader()).getByRole("button"));
    const search = screen.getByRole("searchbox", { name: "Search Skills" });

    await userEvent.type(search, "review");

    expect(dataRowNames()).toEqual(["review-all", "pre-review"]);
    expect(nameHeader()).toHaveAttribute("aria-sort", "none");

    await userEvent.clear(search);

    expect(dataRowNames()).toEqual(["pre-review", "review-all"]);
    expect(nameHeader()).toHaveAttribute("aria-sort", "ascending");
  });

  it("sorts a search result by the header clicked during the search", async () => {
    stubPendingFetch();
    renderView({ primitives: reviews });
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "review",
    );

    await userEvent.click(within(nameHeader()).getByRole("button"));

    expect(dataRowNames()).toEqual(["pre-review", "review-all"]);
    expect(nameHeader()).toHaveAttribute("aria-sort", "ascending");
  });

  it("sorts by status, worst reading first", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["caveman"], [])] });

    await userEvent.click(
      within(
        within(grid()).getByRole("columnheader", { name: /status/i }),
      ).getByRole("button"),
    );

    // Not deployed (tdd) is the resting reading, so it follows Up to date.
    expect(dataRowNames()).toEqual(["caveman", "tdd"]);
  });
});

describe("SkillsView — detail pane", () => {
  it("opens a detail pane naming the skill when its row is chosen", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    expect(
      screen.queryByRole("complementary", { name: /tdd detail/i }),
    ).not.toBeInTheDocument();

    await openRow("tdd");

    const pane = screen.getByRole("complementary", { name: /tdd detail/i });
    expect(
      within(pane).getByRole("heading", { name: /tdd/i }),
    ).toBeInTheDocument();
    // The per-target release lens: tdd is deployed to the one target (#956).
    expect(within(pane).getByText("v1.0.0")).toBeInTheDocument();
  });

  it("states a target whose read failed as a failure, never as loading", async () => {
    stubPendingFetch();
    renderView({
      targets: [
        deployedTo(["tdd"]),
        {
          pending: undefined,
          label: "",
          target: { kind: "repo", repoPath: "/dev/unread" },
          deployed: { status: "unknown" },
          primitives: [],
          drift: ranDrift([]),
        },
      ],
    });

    await openRow("tdd");

    const pane = screen.getByRole("complementary", { name: "tdd detail" });
    expect(pane).not.toHaveTextContent(/Loading/);
    expect(pane.querySelector("[aria-busy='true']")).toBeNull();
    expect(
      within(pane).getByText("Some targets couldn't be read."),
    ).toBeInTheDocument();
  });

  it("opens the pane when a non-name cell of the row is clicked", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    await openRow("Test-driven development.");

    expect(
      screen.getByRole("complementary", { name: /tdd detail/i }),
    ).toBeInTheDocument();
  });

  it("opens the active row's pane with Enter", async () => {
    stubPendingFetch();
    renderView();

    act(() => grid().focus());
    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(
      screen.getByRole("complementary", { name: /caveman detail/i }),
    ).toBeInTheDocument();
  });

  it("closes the pane on Escape and returns focus to the table", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    await openRow("tdd");
    expect(
      screen.getByRole("complementary", { name: /tdd detail/i }),
    ).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    expect(
      screen.queryByRole("complementary", { name: /tdd detail/i }),
    ).not.toBeInTheDocument();
    expect(grid()).toHaveFocus();
  });

  it("keeps the pane open on a row a narrowing search hides", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    await openRow("tdd");
    const search = screen.getByRole("searchbox", {
      name: "Search Skills",
    });
    // Reached from the keyboard: a press on it is outside the pane.
    search.focus();
    await userEvent.keyboard("caveman");

    expect(
      screen.queryByRole("gridcell", { name: "tdd" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: /tdd detail/i }),
    ).toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.keyboard("{Escape}");
    expect(grid()).toHaveFocus();
  });

  it("closes the pane when its close control is activated", async () => {
    stubPendingFetch();
    renderView();

    await openRow("tdd");
    await userEvent.click(
      screen.getByRole("button", { name: "Close tdd detail" }),
    );

    expect(
      screen.queryByRole("complementary", { name: /tdd detail/i }),
    ).not.toBeInTheDocument();
  });

  // The dialog is mounted only while open, so the next skill's starts clean (#66).
  it("clears a stale reinstall action when the selected skill changes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state/global")) {
          return jsonResponse({
            folders: globalAnswer({ claude: [] }).folders,
            primitives: [],
            skipped: [],
          });
        }
        if (url === "/api/deploy/bulk") {
          // A forceable, not-proven-clean refusal for the skill sent.
          return jsonResponse({
            target: { kind: "global" },
            deployed: [],
            attention: [
              {
                name: "tdd",
                error: "deployed-diverged-from-lock",
                forceable: true,
                copyReceipt: "c".repeat(64),
              },
            ],
            failed: [],
          });
        }
        return jsonResponse({ behind: [] });
      }),
    );
    renderView();

    await openRow("tdd");
    await userEvent.click(
      within(
        screen.getByRole("complementary", { name: "tdd detail" }),
      ).getByRole("button", { name: "Deploy skill" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Deploy 1 skill",
    });
    await chooseDeployTarget(dialog, /^Global/);
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Deploy skill" }),
    );
    await within(dialog).findByRole("button", {
      name: "Overwrite and deploy tdd",
    });
    // The footer's Close, after the header's ✕ of the same name.
    await userEvent.click(
      within(dialog)
        .getAllByRole("button", { name: "Close" })
        .at(-1) as HTMLElement,
    );

    // Another skill: the reinstall action must not carry over, or a click
    // would force-overwrite the new skill without its own refusal.
    await openRow("caveman");
    await userEvent.click(
      within(
        screen.getByRole("complementary", { name: "caveman detail" }),
      ).getByRole("button", { name: "Deploy skill" }),
    );
    await screen.findByRole("dialog", { name: "Deploy 1 skill" });

    expect(screen.queryByRole("button", { name: /again/ })).toBeNull();
  });

  it("deploys the skill from the pane, through the deploy dialog", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state/global")) {
          return jsonResponse({
            folders: globalAnswer({ claude: [] }).folders,
            primitives: [],
            skipped: [],
          });
        }
        if (url === "/api/deploy/bulk") {
          return jsonResponse({
            target: { kind: "global" },
            deployed: [{ name: "tdd", version: "v1.0.0" }],
            attention: [],
            failed: [],
          });
        }
        return jsonResponse({ behind: [] });
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    renderView();

    await openRow("tdd");
    await userEvent.click(
      within(
        screen.getByRole("complementary", { name: "tdd detail" }),
      ).getByRole("button", { name: "Deploy skill" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Deploy 1 skill",
    });
    await chooseDeployTarget(dialog, /^Global/);
    const run = within(dialog).getByRole("button", { name: /^Deploy skill/ });
    await waitFor(() => expect(run).toBeEnabled());
    await userEvent.click(run);

    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/deploy/bulk" &&
          init?.method === "POST" &&
          JSON.parse(String(init.body)).names.join() === "tdd",
      ),
    ).toBe(true);
    expect(
      await within(dialog).findAllByText(
        sentence("Deployed 1 of 1 skill to Global."),
      ),
    ).not.toHaveLength(0);
  });
});

describe("SkillsView — bulk staging", () => {
  const checkbox = (name: string) =>
    screen.getByRole("checkbox", { name: `Select ${name}` });

  it("gives each row a checkbox that stages the skill for bulk", async () => {
    stubPendingFetch();
    renderView();

    expect(checkbox("tdd")).not.toBeChecked();
    await userEvent.click(checkbox("tdd"));
    expect(checkbox("tdd")).toBeChecked();
  });

  it("stages the active row with Space", async () => {
    stubPendingFetch();
    renderView();

    act(() => grid().focus());
    await userEvent.keyboard(" ");

    expect(checkbox("tdd")).toBeChecked();
  });

  it("stages a skill without opening its detail pane", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    await userEvent.click(checkbox("tdd"));

    // Model A: staging never toggles the inspection surface.
    expect(
      screen.queryByRole("complementary", { name: /tdd detail/i }),
    ).not.toBeInTheDocument();
  });

  it("stages a skill from the padding around its checkbox", async () => {
    // The 16px box is under the 24px pointer floor; the padded label grows the
    // hit area, toggles staging and never opens the pane.
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    const hitArea = checkbox("tdd").closest("label");
    if (hitArea === null) throw new Error("checkbox has no label hit area");
    await userEvent.click(hitArea);

    expect(checkbox("tdd")).toBeChecked();
    expect(
      screen.queryByRole("complementary", { name: /tdd detail/i }),
    ).not.toBeInTheDocument();
  });

  it("opens a detail pane without staging the skill", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    await openRow("tdd");

    // Model A: inspecting never toggles the staged state.
    expect(
      screen.getByRole("complementary", { name: /tdd detail/i }),
    ).toBeInTheDocument();
    expect(checkbox("tdd")).not.toBeChecked();
  });

  it("keeps a skill staged when the search narrows and re-widens the table", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.click(checkbox("tdd"));
    const search = screen.getByRole("searchbox", {
      name: "Search Skills",
    });
    await userEvent.type(search, "cave");
    expect(
      screen.queryByRole("checkbox", { name: /select tdd/i }),
    ).not.toBeInTheDocument();

    await userEvent.clear(search);

    expect(checkbox("tdd")).toBeChecked();
  });

  const selectionBar = () => screen.queryByRole("group", { name: /selected/ });

  it("raises the selection bar with the count and the actions on the selection", async () => {
    stubPendingFetch();
    renderView();

    expect(selectionBar()).not.toBeInTheDocument();

    await userEvent.click(checkbox("tdd"));
    await userEvent.click(checkbox("caveman"));
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "cave",
    );

    const bar = screen.getByRole("group", { name: "2 selected" });
    expect(bar).toHaveTextContent(/1 hidden by the filter/i);
    expect(
      within(bar).getByRole("button", { name: "Deploy skills" }),
    ).toBeInTheDocument();
  });

  it("keeps the selection bar while the search hides every row", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.click(checkbox("tdd"));
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search Skills" }),
      "nothing matches",
    );

    expect(screen.getByRole("group", { name: "1 selected" })).toHaveTextContent(
      /1 hidden by the filter/i,
    );
  });

  it("retires the selection bar once the last skill is unselected", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.click(checkbox("tdd"));
    expect(selectionBar()).toBeInTheDocument();

    await userEvent.click(checkbox("tdd"));
    expect(selectionBar()).not.toBeInTheDocument();
  });

  it("clears the whole selection from the bar", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.click(checkbox("tdd"));
    await userEvent.click(checkbox("caveman"));
    await userEvent.click(
      screen.getByRole("button", { name: "Clear selection" }),
    );

    expect(selectionBar()).not.toBeInTheDocument();
    expect(checkbox("tdd")).not.toBeChecked();
    expect(checkbox("caveman")).not.toBeChecked();
  });

  it("leaves the selection bar the one primary while the pane is open", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    await openRow("tdd");
    const pane = screen.getByRole("complementary", { name: /tdd detail/i });
    const paneDeploy = within(pane).getByRole("button", {
      name: "Deploy skill",
    });
    expect(paneDeploy).toHaveClass("bg-gray-12");

    await userEvent.click(checkbox("caveman"));

    // #1744: without a primary, the pane foot's items sit behind its ⋯.
    expect(paneDeploy).not.toBeInTheDocument();
    expect(
      within(pane).getByRole("button", { name: "Actions for tdd" }),
    ).not.toHaveClass("bg-gray-12");
    expect(
      within(screen.getByRole("group", { name: "1 selected" })).getByRole(
        "button",
        { name: "Deploy skills" },
      ),
    ).toHaveClass("bg-gray-12");
  });

  it("keeps the pane's primary on a narrow panel, where the pane covers the selection bar", async () => {
    const reportWidth = stubResizeObserver();
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });
    await openRow("tdd");
    await userEvent.click(checkbox("caveman"));
    const pane = screen.getByRole("complementary", { name: /tdd detail/i });
    const footPrimary = () =>
      within(pane).queryByRole("button", { name: "Deploy skill" });

    act(() => reportWidth(44 * 16));
    expect(footPrimary()).toHaveClass("bg-gray-12");

    act(() => reportWidth(45 * 16));
    expect(footPrimary()).toBeNull();
  });

  it("selects every shown skill from the column header", async () => {
    stubPendingFetch();
    renderView();

    await userEvent.click(
      screen.getByRole("checkbox", { name: "Select all skills" }),
    );

    expect(checkbox("tdd")).toBeChecked();
    expect(checkbox("caveman")).toBeChecked();
    expect(
      screen.getByRole("group", { name: "2 selected" }),
    ).toBeInTheDocument();
  });
});

describe("SkillsView — bulk remove entry point (#422)", () => {
  const onTarget = (
    target: DeploymentTarget["target"],
    names: string[],
  ): DeploymentTarget => ({ ...deployedTo(names), target });

  const viewWith = (targets: DeploymentTarget[]) => {
    stubPendingFetch();
    renderView({ targets });
  };

  it("offers a bulk remove once the skill is on two or more targets", async () => {
    viewWith([
      onTarget({ kind: "global" }, ["tdd"]),
      onTarget({ kind: "repo", repoPath: "/dev/acme-web" }, ["tdd"]),
    ]);

    await openRow("tdd");

    const menu = await openFootMenu(
      screen.getByRole("complementary", { name: "tdd detail" }),
      "tdd",
    );
    expect(
      menu.getByRole("menuitem", { name: "Remove from all 2 targets" }),
    ).toBeInTheDocument();
  });

  it("offers none on a single target, where the target's own remove already is", async () => {
    viewWith([onTarget({ kind: "global" }, ["tdd"])]);

    await openRow("tdd");

    const menu = await openFootMenu(
      screen.getByRole("complementary", { name: "tdd detail" }),
      "tdd",
    );
    expect(
      menu.queryByRole("menuitem", { name: /remove from all/i }),
    ).toBeNull();
  });

  it("keeps today's line, and no section, when the skill is deployed nowhere", async () => {
    viewWith([onTarget({ kind: "global" }, ["caveman"])]);

    await openRow("tdd");

    // The press focuses the grid, so the row's card is open beside the pane.
    const pane = screen.getByRole("complementary", { name: "tdd detail" });
    expect(
      within(pane).getByText(/Not deployed to any target\./i),
    ).toBeInTheDocument();
    const menu = await openFootMenu(pane, "tdd");
    expect(
      menu.queryByRole("menuitem", { name: /remove from all/i }),
    ).toBeNull();
  });

  // #1436: the foot counts the targets the removal covers; Global is one.
  it("counts global once in the foot, as the removal does", async () => {
    viewWith([
      { ...onTarget({ kind: "global" }, ["tdd"]), label: "Global" },
      onTarget({ kind: "repo", repoPath: "/dev/acme-web" }, ["tdd"]),
    ]);

    await openRow("tdd");

    const pane = screen.getByRole("complementary", { name: "tdd detail" });
    expect(
      within(pane)
        .getAllByRole("listitem")
        .map((row) => row.textContent?.replace(/v1\.0\.0.*$/, "")),
    ).toHaveLength(2);
    const menu = await openFootMenu(pane, "tdd");
    expect(
      menu.getByRole("menuitem", { name: "Remove from all 2 targets" }),
    ).toBeInTheDocument();
  });

  it("offers none where Global is the only target", async () => {
    viewWith([{ ...onTarget({ kind: "global" }, ["tdd"]), label: "Global" }]);

    await openRow("tdd");

    // The Global row's own Remove from target already does it.
    const menu = await openFootMenu(
      screen.getByRole("complementary", { name: "tdd detail" }),
      "tdd",
    );
    expect(
      menu.queryByRole("menuitem", { name: /remove from all/i }),
    ).toBeNull();
  });

  it("leaves a target whose deploy-state has not loaded out of the count", async () => {
    viewWith([
      onTarget({ kind: "global" }, ["tdd"]),
      onTarget({ kind: "repo", repoPath: "/dev/acme-web" }, ["tdd"]),
      {
        pending: undefined,
        label: "",
        target: { kind: "repo", repoPath: "/dev/unread" },
        deployed: { status: "pending" },
        primitives: [],
        drift: ranDrift([]),
      },
    ]);

    await openRow("tdd");

    const menu = await openFootMenu(
      screen.getByRole("complementary", { name: "tdd detail" }),
      "tdd",
    );
    expect(
      menu.getByRole("menuitem", { name: "Remove from all 2 targets" }),
    ).toBeInTheDocument();
  });
});

describe("SkillsView — reading", () => {
  // The screen's own region; a notice carries a role of its own.
  const region = () => {
    const found = screen
      .getAllByRole("status")
      .find((each) => each.classList.contains("sr-only"));
    if (found === undefined) throw new Error("no status region");
    return found;
  };

  it("draws skeleton rows while a slow read runs and marks the table busy", () => {
    vi.useFakeTimers();
    renderView({ primitives: undefined, reading: true });
    act(() => vi.advanceTimersByTime(1300));

    expect(grid()).toHaveAttribute("aria-busy", "true");
    expect(within(grid()).getAllByRole("row").length).toBeGreaterThan(1);
  });

  it("announces a read when its skeleton appears, then the Skills loaded", () => {
    vi.useFakeTimers();
    const view = renderView({ primitives: undefined });
    expect(region()).toBeEmptyDOMElement();

    view.rerender(<SkillsView {...baseProps} primitives={undefined} reading />);
    act(() => vi.advanceTimersByTime(1300));
    expect(region()).toHaveTextContent("Loading the Skills…");

    view.rerender(<SkillsView {...baseProps} />);
    act(() => vi.advanceTimersByTime(500));
    expect(region()).toHaveTextContent("Skills loaded.");
  });

  it("keeps the previous rows under a failed re-read, with the notice above them", async () => {
    const onReread = vi.fn();
    stubPendingFetch();
    renderView({
      onReread,
      failure: {
        level: "error",
        label: "Couldn't read the Inventory",
        message: "Select Re-read Skills to try again.",
      },
    });

    expect(screen.getByText("Couldn't read the Inventory")).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: "tdd" })).toBeInTheDocument();
    const notice = screen
      .getByText("Couldn't read the Inventory")
      .closest<HTMLElement>('[role="status"]');
    if (notice === null) throw new Error("the notice isn't a status region");
    await userEvent.click(
      within(notice).getByRole("button", { name: "Re-read Skills" }),
    );
    expect(onReread).toHaveBeenCalledOnce();
  });
});

// A registered repo following one release; `changed` names the skills that
// release changed, which read Behind on it.
const onRepo = (
  repoPath: string,
  names: string[],
  changed: string[] = [],
): DeploymentTarget => {
  const releaseHead: ReleaseHead = {
    release: "v0.3.2",
    latestRelease: "v0.3.4",
    changed: changed.length,
    changedSkills: changed,
    selection: names,
    selected: names.length,
    comparedAt: "2026-09-12T10:00:00.000Z",
  };
  return {
    pending: undefined,
    label: repoPath.split("/").at(-1) ?? repoPath,
    target: { kind: "repo", repoPath },
    deployed: readyView(names),
    primitives: names.map((name) => ({
      type: "skill" as const,
      name,
      version: "v0.3.2",
    })),
    drift: driftViewModel(
      { data: { behind: [] }, isError: false },
      releaseHead,
    ),
    releaseHead,
  };
};

const repos = [{ path: "/projects/alpha" }, { path: "/projects/beta" }];

async function openMenu(name: string) {
  await userEvent.click(
    within(grid()).getByRole("button", { name: `Actions for ${name}` }),
  );
  return screen.findByRole("menu");
}

const menuItems = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole("menuitem")
    .map((item) => item.textContent);

describe("SkillsView — row menu", () => {
  // #1065: the row's ⋮ and the pane's foot hold the same items.
  it("offers Deploy skill, and leaves Update target to the Behind target's row", async () => {
    stubPendingFetch();
    renderView({
      repos,
      targets: [onRepo("/projects/beta", ["tdd"], ["tdd"])],
    });

    expect(menuItems(await openMenu("tdd"))).toEqual([
      "Deploy skill",
      "Delete skill",
    ]);
  });

  it("offers the removal where the skill reaches two targets, as the pane does", async () => {
    stubPendingFetch();
    renderView({
      repos,
      targets: [
        onRepo("/projects/alpha", ["tdd"]),
        onRepo("/projects/beta", ["tdd"]),
      ],
    });

    expect(menuItems(await openMenu("tdd"))).toEqual([
      "Deploy skill",
      "Remove from all 2 targets",
      "Delete skill",
    ]);
    await userEvent.keyboard("{Escape}");
    await openRow("tdd");
    const pane = screen.getByRole("complementary", { name: "tdd detail" });
    expect(
      within(pane).getByRole("button", { name: "Deploy skill" }),
    ).toBeInTheDocument();
    const menu = await openFootMenu(pane, "tdd");
    expect(
      menu.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["Remove from all 2 targets", "Delete skill"]);
  });

  it("opens the deploy dialog for this skill alone on Deploy skill", async () => {
    stubPendingFetch();
    renderView({ repos });

    await openMenu("tdd");
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Deploy skill" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Deploy 1 skill" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "tdd detail", hidden: true }),
    ).toBeInTheDocument();
  });

  it("opens the same dialog from the pane's foot", async () => {
    stubPendingFetch();
    renderView({ repos });

    await openRow("tdd");
    await userEvent.click(
      within(
        screen.getByRole("complementary", { name: "tdd detail" }),
      ).getByRole("button", { name: "Deploy skill" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Deploy 1 skill" }),
    ).toBeInTheDocument();
  });

  it("opens the removal for every target on its menu item", async () => {
    stubPendingFetch();
    renderView({
      repos,
      targets: [
        onRepo("/projects/alpha", ["tdd"]),
        onRepo("/projects/beta", ["tdd"]),
      ],
    });

    await openMenu("tdd");
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Remove from all 2 targets" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Remove tdd from 2 targets" }),
    ).toBeInTheDocument();
  });

  // #1485: the pane's ⋯ is the dialog's opener, so Cancel lands back on it.
  it("returns focus to the pane's ⋯ when the removal it opened is cancelled", async () => {
    stubPendingFetch();
    renderView({
      repos,
      targets: [
        onRepo("/projects/alpha", ["tdd"]),
        onRepo("/projects/beta", ["tdd"]),
      ],
    });

    await openRow("tdd");
    const pane = screen.getByRole("complementary", { name: "tdd detail" });
    const foot = await openFootMenu(pane, "tdd");
    await userEvent.click(
      foot.getByRole("menuitem", { name: "Remove from all 2 targets" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Remove tdd from 2 targets",
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );

    expect(
      within(pane).getByRole("button", { name: "Actions for tdd" }),
    ).toHaveFocus();
  });
});

describe("SkillsView — a target row in the pane", () => {
  const targetMenu = async (label: string) => {
    const pane = screen.getByRole("complementary", { name: "tdd detail" });
    const named =
      label === "Claude Code" || label === "Global"
        ? label
        : `/projects/${label}`;
    await userEvent.click(
      within(pane).getByRole("button", { name: `Actions for ${named}` }),
    );
    return screen.findByRole("menu");
  };

  it("offers Update target only on a target where the skill is Behind", async () => {
    stubPendingFetch();
    renderView({
      repos,
      targets: [
        onRepo("/projects/alpha", ["tdd"]),
        onRepo("/projects/beta", ["tdd"], ["tdd"]),
      ],
    });
    await openRow("tdd");

    expect(menuItems(await targetMenu("beta"))).toEqual([
      "Update target",
      "Remove from target",
    ]);
    await userEvent.keyboard("{Escape}");
    expect(menuItems(await targetMenu("alpha"))).toEqual([
      "Remove from target",
    ]);
  });

  // #1454: the mark Deploy-state's pane gives the same target and skill.
  it("marks a target as Deploy-state's pane does: its unfinished operation, else the skill's own copy", async () => {
    stubPendingFetch();
    const alpha = onRepo("/projects/alpha", ["tdd"]);
    const beta = onRepo("/projects/beta", ["tdd"]);
    renderView({
      repos,
      targets: [
        { ...alpha, pending: "deploy" },
        {
          ...beta,
          primitives: [
            {
              type: "skill",
              name: "tdd",
              version: "v0.3.2",
              copy: "local-edits",
            },
          ],
        },
      ],
    });
    await openRow("tdd");

    const pane = screen.getByRole("complementary", { name: "tdd detail" });
    const row = (label: string) =>
      htmlElement(
        within(pane)
          .getAllByRole("listitem")
          .find((item) => within(item).queryByText(label) !== null),
      );
    expect(
      within(row("alpha")).getByRole("img", { name: "Deploy incomplete" }),
    ).toBeInTheDocument();
    expect(
      within(row("beta")).getByRole("img", { name: "Local edits" }),
    ).toBeInTheDocument();
  });

  it("names View Deploy-state where the screen can open that row", async () => {
    stubPendingFetch();
    const onShowTarget = vi.fn();
    renderView({
      repos,
      targets: [onRepo("/projects/beta", ["tdd"])],
      onShowTarget,
    });
    await openRow("tdd");

    const menu = await targetMenu("beta");
    expect(menuItems(menu)).toEqual([
      "View Deploy-state",
      "Remove from target",
    ]);
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: "View Deploy-state" }),
    );
    expect(onShowTarget).toHaveBeenCalledWith("repo:/projects/beta");
  });

  // Priced with this skill, as the Skills entrance always was (#955).
  it("opens Update target for that target, priced with this skill", async () => {
    const previews: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) === "/api/deploy/update/preflight") {
          previews.push(JSON.parse(String(init?.body)));
          return new Promise<Response>(() => {});
        }
        return jsonResponse({ tools: [], primitives: [], skipped: [] });
      }),
    );
    renderView({
      repos,
      targets: [onRepo("/projects/beta", ["tdd"], ["tdd"])],
    });
    await openRow("tdd");

    await targetMenu("beta");
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Update target" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Update beta" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(previews).toEqual([
        { target: { kind: "repo", repoPath: "/projects/beta" }, add: "tdd" },
      ]),
    );
  });

  // Global is one target: its one row removes from every Global folder.
  it("offers Remove from target on the one Global row", async () => {
    stubPendingFetch();
    renderView({
      targets: [
        {
          ...deployedTo(["tdd"]),
          target: { kind: "global" },
          label: "Global",
          folders: ["~/.claude/skills", "~/.agents/skills"],
        },
      ],
    });
    await openRow("tdd");

    expect(menuItems(await targetMenu("Global"))).toEqual([
      "Remove from target",
    ]);
  });

  it("opens the removal from that one target, confirmed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input) === "/api/deploy/remove/preflight") {
          return new Promise<Response>(() => {});
        }
        return jsonResponse({ tools: [], primitives: [], skipped: [] });
      }),
    );
    renderView({
      repos,
      targets: [
        onRepo("/projects/alpha", ["tdd"]),
        onRepo("/projects/beta", ["tdd"]),
      ],
    });
    await openRow("tdd");

    await targetMenu("beta");
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Remove from target" }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("tdd");
    // Named as the pane's row names it, the whole path on hover (#1476).
    expect(within(dialog).getByText("beta")).toHaveAttribute(
      "title",
      "/projects/beta",
    );
  });

  it("names a refusal over local edits by that target's own reading", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input) === "/api/deploy/remove/preflight"
          ? stubResponse({
              body: { error: "deployed-diverged-from-lock" },
              status: 409,
            } satisfies RemoveCheckAnswer)
          : new Promise<Response>(() => {}),
      ),
    );
    const beta = onRepo("/projects/beta", ["tdd"]);
    renderView({
      repos,
      targets: [
        onRepo("/projects/alpha", ["tdd"]),
        {
          ...beta,
          primitives: beta.primitives.map((primitive) => ({
            ...primitive,
            copy: "edits-in-harness" as const,
          })),
        },
      ],
    });
    await openRow("tdd");

    await targetMenu("beta");
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Remove from target" }),
    );

    const alert = await within(await screen.findByRole("dialog")).findByRole(
      "alert",
    );
    expect(within(alert).getByText("Edits in your clone")).toBeInTheDocument();
    expect(alert).toHaveTextContent(
      "First select Deploy skill to restore the released files.",
    );
  });
});

const behindSentence = (count: number) =>
  sentence(
    plainText(
      skillStateLine({
        kind: "behind",
        count,
        total: count,
        from: "v0.3.2",
        to: "v1.4.0",
        updatable: true,
      }),
    ),
  );

describe("SkillsView — hover card", () => {
  it("summarises the status on hover, naming each target and its reading", async () => {
    stubPendingFetch();
    renderView({ targets: [onRepo("/projects/beta", ["tdd"], ["tdd"])] });

    await hoverOpen(within(grid()).getByText("Behind"));

    const card = await screen.findByText(behindSentence(1));
    const row = within(card.parentElement as HTMLElement).getByRole("listitem");
    expect(row).toHaveTextContent("beta");
    expect(row).toHaveTextContent("v0.3.2");
    expect(row).toHaveTextContent("Behind");
  });

  it("opens with the status badge, then the reach list", async () => {
    stubPendingFetch();
    renderView({ targets: [onRepo("/projects/beta", ["tdd"], ["tdd"])] });

    await hoverOpen(within(grid()).getByText("Behind"));

    const reach = await screen.findByText(behindSentence(1));
    const card = floatHolding(reach);
    const [badge] = within(card).getAllByText("Behind");
    expect(
      (badge as HTMLElement).compareDocumentPosition(reach) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  it("dates the card by its oldest-read target", async () => {
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      now: new Date("2026-09-12T11:00:00.000Z"),
    });
    stubPendingFetch();
    const fresh = onRepo("/projects/alpha", ["tdd"], ["tdd"]);
    renderView({
      targets: [
        {
          ...fresh,
          releaseHead: {
            ...(fresh.releaseHead as ReleaseHead),
            comparedAt: "2026-09-12T10:45:00.000Z",
          },
        },
        onRepo("/projects/beta", ["tdd"], ["tdd"]),
      ],
    });

    await hoverOpen(within(grid()).getByText("Behind"));

    const reach = await screen.findByText(behindSentence(2));
    const card = floatHolding(reach);
    expect(within(card).getByText("Read 1 h ago")).toBeInTheDocument();
  });

  it("states a never-read target in the card's read age", async () => {
    stubPendingFetch();
    const beta = onRepo("/projects/beta", ["tdd"], ["tdd"]);
    renderView({
      targets: [
        onRepo("/projects/alpha", ["tdd"], ["tdd"]),
        {
          ...beta,
          releaseHead: {
            ...(beta.releaseHead as ReleaseHead),
            comparedAt: null,
          },
        },
      ],
    });

    await hoverOpen(within(grid()).getByText("Behind"));

    const reach = await screen.findByText(behindSentence(2));
    const card = floatHolding(reach);
    expect(within(card).getByText("Not read yet")).toBeInTheDocument();
  });

  it("shows no read age where no target carries a read time", async () => {
    stubPendingFetch();
    renderView({ targets: [deployedTo(["tdd"])] });

    await hoverOpen(within(grid()).getByText("Up to date"));

    const reach = await screen.findByText(sentence("Deployed to 1 target."));
    const card = floatHolding(reach);
    expect(within(card).queryByText(/^Read |Not read yet/)).toBeNull();
  });

  it("opens the Targets card for the keyboard's row while Display hides Status", async () => {
    stubPendingFetch();
    renderView({ targets: [onRepo("/projects/beta", ["tdd"])] });
    await userEvent.click(screen.getByRole("button", { name: "Display" }));
    await userEvent.click(
      await screen.findByRole("menuitemcheckbox", { name: "Status" }),
    );
    await userEvent.keyboard("{Escape}");

    act(() => grid().focus());

    expect(
      await screen.findAllByText(sentence("Deployed to 1 target.")),
    ).toHaveLength(1);
  });

  it("expands the Targets number into its targets on hover", async () => {
    stubPendingFetch();
    renderView({
      targets: [
        onRepo("/projects/alpha", ["tdd"]),
        onRepo("/projects/beta", ["tdd"]),
      ],
    });

    await hoverOpen(within(grid()).getByText("2"));

    expect(
      await screen.findByText(sentence("Deployed to 2 targets.")),
    ).toBeInTheDocument();
  });

  it("opens the Status cell's card for the keyboard's row while Status and Targets both show", async () => {
    stubPendingFetch();
    renderView({ targets: [onRepo("/projects/beta", ["tdd"])] });
    const headers = within(grid())
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    const cellOf = (column: string) => {
      const row = within(grid())
        .getAllByRole("row")
        .find((each) => within(each).queryByText("tdd") !== null);
      return within(row as HTMLElement).getAllByRole("gridcell")[
        headers.indexOf(column)
      ] as HTMLElement;
    };

    act(() => grid().focus());
    await screen.findByText(sentence("Deployed to 1 target."));

    const triggerOf = (column: string) =>
      cellOf(column).querySelector("[data-state]");
    expect(triggerOf("Status")).toHaveAttribute("data-state", "open");
    expect(triggerOf("Targets")).toHaveAttribute("data-state", "closed");
  });
});

describe("SkillsView — paging the pane", () => {
  it("states the open row's place and pages through the rows as shown", async () => {
    stubPendingFetch();
    renderView();

    // Sorted by name: caveman, then tdd.
    await userEvent.click(
      within(
        within(grid()).getByRole("columnheader", { name: /name/i }),
      ).getByRole("button"),
    );
    await openRow("caveman");
    const pane = screen.getByRole("complementary", { name: "caveman detail" });
    expect(pane).toHaveTextContent("1 / 2");

    await userEvent.keyboard("{ArrowDown}");

    const next = screen.getByRole("complementary", { name: "tdd detail" });
    expect(next).toHaveTextContent("2 / 2");
    expect(within(next).getByRole("heading", { name: "tdd" })).toHaveFocus();
  });

  it("keeps one foot while paging past a skill on two targets", async () => {
    stubPendingFetch();
    renderView({
      targets: [
        { ...deployedTo(["tdd"]), label: "Global" },
        {
          ...deployedTo(["tdd"]),
          label: "acme-web",
          target: { kind: "repo", repoPath: "/dev/acme-web" },
        },
      ],
    });

    await openRow("tdd");
    await userEvent.keyboard("{ArrowDown}{ArrowUp}{ArrowDown}");

    const pane = screen.getByRole("complementary", { name: "caveman detail" });
    expect(
      within(pane).getAllByRole("button", { name: "Deploy skill" }),
    ).toHaveLength(1);
  });

  it("returns focus to the table on the row it paged to", async () => {
    stubPendingFetch();
    renderView();

    await openRow("tdd");
    await userEvent.keyboard("{ArrowDown}{Escape}");

    expect(grid()).toHaveFocus();
    const id = grid().getAttribute("aria-activedescendant");
    expect(document.getElementById(id ?? "")).toHaveTextContent("caveman");
  });
});

const unread = (repoPath: string): DeploymentTarget => {
  const target = onRepo(repoPath, ["tdd"]);
  const releaseHead: ReleaseHead = {
    ...(target.releaseHead as ReleaseHead),
    changedSkills: undefined,
  };
  return {
    ...target,
    drift: driftViewModel(
      { data: { behind: [] }, isError: false },
      releaseHead,
    ),
    releaseHead,
  };
};

const copied = (
  target: DeploymentTarget,
  copy: "local-edits" | "edits-in-harness",
): DeploymentTarget => ({
  ...target,
  primitives: target.primitives.map((primitive) => ({ ...primitive, copy })),
});

const behind = (repoPath: string) => onRepo(repoPath, ["tdd"], ["tdd"]);
const current = (repoPath: string) => onRepo(repoPath, ["tdd"]);

async function openStatusCard(badge: string) {
  await hoverOpen(within(grid()).getByText(badge));
  const [first] = await screen.findAllByRole("listitem");
  return floatHolding(htmlElement(first));
}

const listedTargets = (container: HTMLElement) =>
  within(container)
    .getAllByRole("listitem")
    .map(
      (item) =>
        /alpha|beta|gamma|delta/.exec(item.textContent ?? "")?.[0] ?? "",
    );

describe("SkillsView — worst targets first", () => {
  it("lists the Behind target above three Unknown ones, as the badge reads Behind", async () => {
    stubPendingFetch();
    renderView({
      targets: [
        unread("/p/alpha"),
        unread("/p/beta"),
        unread("/p/gamma"),
        behind("/p/delta"),
      ],
    });

    const card = await openStatusCard("Behind");

    expect(listedTargets(card)).toEqual(["delta", "alpha", "beta"]);
  });
});

describe("SkillsView — the hover card's sentence", () => {
  const sentenceOf = (state: SkillState) =>
    sentence(plainText(skillStateLine(state)));

  it.each<[string, DeploymentTarget[], SkillState]>([
    [
      "Local edits",
      [copied(current("/p/alpha"), "local-edits"), current("/p/beta")],
      { kind: "local-edits", count: 1, total: 2 },
    ],
    [
      "Behind",
      [behind("/p/alpha"), current("/p/beta")],
      {
        kind: "behind",
        count: 1,
        total: 2,
        from: "v0.3.2",
        to: "v1.4.0",
        updatable: true,
      },
    ],
  ])(
    "under %s, says the pane's sentence in place of the target count",
    async (badge, targets, state) => {
      stubPendingFetch();
      renderView({ targets });

      const card = await openStatusCard(badge);

      expect(within(card).getByText(sentenceOf(state))).toBeInTheDocument();
      expect(within(card).queryByText(sentence(deployedToLine(2)))).toBeNull();
    },
  );

  it.each<[string, DeploymentTarget[], SkillState]>([
    [
      "Edits in your clone",
      [copied(current("/p/alpha"), "edits-in-harness"), current("/p/beta")],
      { kind: "edits-in-harness", count: 1, total: 2 },
    ],
    ["Unknown", [unread("/p/alpha"), current("/p/beta")], { kind: "unknown" }],
    [
      "Up to date",
      [current("/p/alpha"), current("/p/beta")],
      { kind: "up-to-date" },
    ],
  ])(
    "under %s, says the pane's sentence above the target count",
    async (badge, targets, state) => {
      stubPendingFetch();
      renderView({ targets });

      const card = await openStatusCard(badge);

      const line = within(card).getByText(sentenceOf(state));
      const count = within(card).getByText(sentence(deployedToLine(2)));
      expect(
        line.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).not.toBe(0);
    },
  );

  it("keeps the line for a skill deployed nowhere", async () => {
    stubPendingFetch();
    renderView();

    const [badge] = within(grid()).getAllByText("Not deployed");
    await hoverOpen(htmlElement(badge));

    expect(
      await screen.findByText(sentence(deployedToLine(0))),
    ).toBeInTheDocument();
  });

  it("leaves the state sentence out under a waiting deletion", async () => {
    stubPendingFetch();
    renderView({
      targets: [copied(current("/p/alpha"), "local-edits")],
      waiting: new Map([
        [
          "tdd",
          {
            type: "skill",
            name: "tdd",
            stage: "pending-review",
            change: "deletion",
            renamedTo: null,
          },
        ],
      ]),
    });

    const card = await openStatusCard("Local edits");

    expect(
      within(card).queryByText(
        sentenceOf({ kind: "local-edits", count: 1, total: 1 }),
      ),
    ).toBeNull();
    expect(
      within(card).getByText(sentence(deployedToLine(1))),
    ).toBeInTheDocument();
  });
});

describe("SkillsView — the pane beside its card", () => {
  const behindFact = () =>
    within(screen.getByRole("complementary", { name: "tdd detail" })).getByText(
      "Behind",
      { selector: "dt" },
    ).nextElementSibling?.textContent;

  it("counts an edited target a newer release changed, and keeps Local edits", async () => {
    stubPendingFetch();
    renderView({
      targets: [
        copied(behind("/p/alpha"), "local-edits"),
        behind("/p/beta"),
        unread("/p/gamma"),
        current("/p/delta"),
      ],
    });
    expect(statusAndReach("tdd")).toEqual(["Local edits", "4"]);

    await openRow("tdd");

    expect(behindFact()).toBe(ofTotal(2, 4));
  });

  it("lists the targets in the card's order, unfinished first among equals", async () => {
    stubPendingFetch();
    renderView({
      targets: [
        current("/p/alpha"),
        behind("/p/beta"),
        { ...behind("/p/gamma"), pending: "deploy" },
        copied(current("/p/delta"), "local-edits"),
      ],
    });
    const expected = ["delta", "gamma", "beta"];
    expect(listedTargets(await openStatusCard("Local edits"))).toEqual(
      expected,
    );

    await openRow("tdd");

    const pane = screen.getByRole("complementary", { name: "tdd detail" });
    expect(listedTargets(pane)).toEqual([...expected, "alpha"]);
  });
});
