import type { CategoryList, InventoryPrimitive } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PromptsPanel } from "../prompts/prompts-panel";
import { SkillsPanel } from "../skills/skills-panel";
import { jsonResponse, renderAtUrl, renderWithQuery } from "../test-utils";
import { categorySearch } from "./category-view";

// Filter, Display and the Category column on Skills and Prompts, over a
// stubbed server, opened from a URL as a Settings count link opens them.

afterEach(() => {
  vi.unstubAllGlobals();
});

type Assignment = CategoryList["assignments"][number];

const skill = (name: string): InventoryPrimitive => ({
  type: "skill",
  name,
  description: "A skill.",
  path: `.apm/skills/${name}`,
  pendingRelease: null,
});

const prompt = (name: string): InventoryPrimitive => ({
  type: "prompt",
  name,
  description: "A prompt.",
  path: `.maestro/prompts/${name}.md`,
  pendingRelease: null,
  text: "Do it.",
  example: "",
  nameValid: true,
});

const NAMES = ["Code review", "Planning", "Writing"];

const ASSIGNMENTS: Assignment[] = [
  { type: "skill", name: "tdd", category: "Planning" },
  { type: "skill", name: "grill", category: "Planning" },
  { type: "skill", name: "review", category: "Code review" },
  { type: "prompt", name: "standup", category: "Planning" },
  { type: "prompt", name: "pr-check", category: "Code review" },
];

const listOf = (names: string[], assignments: Assignment[]): CategoryList => ({
  categories: names.map((name) => ({
    name,
    skills: assignments.filter(
      (each) => each.type === "skill" && each.category === name,
    ).length,
    prompts: assignments.filter(
      (each) => each.type === "prompt" && each.category === name,
    ).length,
  })),
  assignments,
});

function stubServer({
  names = NAMES,
  assignments = ASSIGNMENTS,
  categories,
}: {
  names?: string[];
  assignments?: Assignment[];
  /** Answers the category read; by default at once. */
  categories?: () => Promise<Response>;
} = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/categories") {
        return categories
          ? categories()
          : jsonResponse(listOf(names, assignments));
      }
      if (url.startsWith("/api/registry")) return jsonResponse({ repos: [] });
      if (url.startsWith("/api/harness")) {
        return jsonResponse({ error: "not-configured" }, 409);
      }
      return jsonResponse({
        primitives: [
          ...["tdd", "grill", "review", "research"].map(skill),
          ...["standup", "pr-check", "notes"].map(prompt),
        ],
        unreadTypes: [],
      });
    }),
  );
}

type Screen = {
  name: string;
  path: string;
  panel: ReactNode;
  rows: string[];
  filter: string[];
  withoutCategories: { heading: string; picked: string[] };
  /** Rows and group headers when grouped by category. */
  grouped: string[];
  planning: string[];
};

const SCREENS: Screen[] = [
  {
    name: "Skills",
    path: "/inventory/skills",
    panel: <SkillsPanel />,
    rows: ["tdd", "grill", "review", "research"],
    filter: ["All", "Code review", "Planning", "Writing", "No category"],
    withoutCategories: { heading: "Status", picked: [] },
    grouped: [
      "Code review 1",
      "review",
      "Planning 2",
      "tdd",
      "grill",
      "No category 1",
      "research",
    ],
    planning: ["tdd", "grill"],
  },
  {
    name: "Prompts",
    path: "/inventory/prompts",
    panel: <PromptsPanel />,
    rows: ["standup", "pr-check", "notes"],
    filter: ["All", "Code review", "Planning", "Writing", "No category"],
    withoutCategories: { heading: "Category", picked: ["All"] },
    grouped: [
      "Code review 1",
      "pr-check",
      "Planning 1",
      "standup",
      "No category 1",
      "notes",
    ],
    planning: ["standup"],
  },
];

const renderAt = (entry: string, panel: ReactNode) =>
  renderWithQuery(
    <MemoryRouter useTransitions={false} initialEntries={[entry]}>
      {panel}
    </MemoryRouter>,
  );

// The table's lines in order: a group header as its words and count, a row
// as its name.
function lines(names: readonly string[]): string[] {
  const grid = screen.getByRole("grid");
  return [...grid.querySelectorAll("tbody tr")].flatMap((row) => {
    const fold = within(row as HTMLElement).queryByRole("button", {
      name: /^(Collapse|Expand) /,
    });
    if (fold !== null) {
      return [row.textContent ?? ""];
    }
    const name = names.find((each) =>
      within(row as HTMLElement).queryByRole("gridcell", { name: each }),
    );
    return name === undefined ? [] : [name];
  });
}

async function openMenu(name: RegExp) {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.findByRole("menu");
}

describe.each(SCREENS)("Category on $name", (each) => {
  it("narrows the list with Filter's Category section", async () => {
    stubServer();
    renderAt(each.path, each.panel);
    await screen.findByRole("gridcell", { name: each.rows[0] });

    const menu = await openMenu(/^Filter/);
    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((item) => item.textContent?.replace("●", "")),
    ).toEqual(each.filter);
    await userEvent.click(
      within(menu).getByRole("menuitemradio", { name: "Planning" }),
    );
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(lines(each.rows)).toEqual([
        `Planning ${each.planning.length}`,
        ...each.planning,
      ]),
    );
    expect(
      screen.getByRole("button", { name: "Filter, 1 active" }),
    ).toBeInTheDocument();
  });

  it("opens grouped by category, each header counted and No category last", async () => {
    stubServer();
    renderAt(each.path, each.panel);

    await waitFor(() => expect(lines(each.rows)).toEqual(each.grouped));
    const menu = await openMenu(/^Display/);
    expect(
      within(menu).getByRole("menuitemradio", { name: "Category" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("opens ungrouped while no category exists", async () => {
    stubServer({ names: [], assignments: [] });
    renderAt(each.path, each.panel);
    await screen.findByRole("gridcell", { name: each.rows[0] });

    expect(lines(each.rows)).toEqual(each.rows);
    const menu = await openMenu(/^Filter/);
    expect(
      within(menu).queryByRole("menuitemradio", { name: "No category" }),
    ).toBeNull();
  });

  it.each([
    ["no category exists", async () => jsonResponse(listOf([], []))],
    ["the categories load", () => new Promise<Response>(() => {})],
    [
      "the categories could not be read",
      async () => new Response(null, { status: 500 }),
    ],
  ])(
    "lists in Filter what the screen offers while %s",
    async (_, categories) => {
      stubServer({ categories });
      renderAt(each.path, each.panel);
      await screen.findByRole("gridcell", { name: each.rows[0] });

      const menu = await openMenu(/^Filter$/);
      expect(
        within(menu)
          .getAllByText(/^(Category|Finding|Status)$/)
          .map((heading) => heading.textContent),
      ).toEqual([each.withoutCategories.heading]);
      expect(
        within(menu)
          .queryAllByRole("menuitemradio", { checked: true })
          .map((item) => item.textContent?.replace("●", "")),
      ).toEqual(each.withoutCategories.picked);
      expect(
        within(menu).queryAllByRole("menuitemradio", { checked: false }),
      ).toEqual([]);
    },
  );

  it("keeps the category in the URL when Display changes before the categories are read", async () => {
    stubServer({ categories: () => new Promise<Response>(() => {}) });
    const { url } = renderAtUrl(
      each.panel,
      `${each.path}${categorySearch("Planning")}`,
    );
    await screen.findByRole("gridcell", { name: each.rows[0] });

    await userEvent.click(
      within(await openMenu(/^Display/)).getByRole("menuitemcheckbox", {
        name: "Description",
      }),
    );

    expect(new URLSearchParams(url.search()).get("category")).toBe("Planning");
    expect(new URLSearchParams(url.search()).has("hide")).toBe(true);
  });

  it("opens ungrouped, never as one No category group, while none of its rows has a category", async () => {
    stubServer({ assignments: [] });
    renderAt(each.path, each.panel);
    await screen.findByRole("gridcell", { name: each.rows[0] });

    expect(lines(each.rows)).toEqual(each.rows);
  });

  it("groups by category once the list arrives after the rows", async () => {
    let answer: (response: Response) => void = () => {};
    stubServer({
      categories: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    renderAt(each.path, each.panel);
    await screen.findByRole("gridcell", { name: each.rows[0] });
    expect(lines(each.rows)).toEqual(each.rows);

    answer(jsonResponse(listOf(NAMES, ASSIGNMENTS)));

    await waitFor(() => expect(lines(each.rows)).toEqual(each.grouped));
  });

  it("opens filtered to the category its URL names", async () => {
    stubServer();
    renderAt(`${each.path}${categorySearch("Planning")}`, each.panel);

    await waitFor(() =>
      expect(lines(each.rows)).toEqual([
        `Planning ${each.planning.length}`,
        ...each.planning,
      ]),
    );
    const menu = await openMenu(/^Filter, 1 active/);
    expect(
      within(menu).getByRole("menuitemradio", { name: "Planning" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("keeps the category in the URL, and puts a later Filter pick there in place", async () => {
    stubServer();
    const { url } = renderAtUrl(
      each.panel,
      `${each.path}${categorySearch("Planning")}`,
    );
    await waitFor(() =>
      expect(lines(each.rows)).toEqual([
        `Planning ${each.planning.length}`,
        ...each.planning,
      ]),
    );
    expect(url.search()).toBe("?category=Planning");

    const menu = await openMenu(/^Filter/);
    await userEvent.click(
      within(menu).getByRole("menuitemradio", { name: "Code review" }),
    );

    expect(url.search()).toBe("?category=Code+review");
    expect(url.navigation()).toBe("REPLACE");

    await userEvent.click(
      within(await openMenu(/^Filter/)).getByRole("menuitemradio", {
        name: "No category",
      }),
    );
    expect(url.search()).toBe("?category=No+category");
  });

  it("offers no Filter item for a category named all, and reads it in the URL as All", async () => {
    stubServer({ names: [...NAMES, "all"] });
    renderAt(`${each.path}?category=all`, each.panel);

    await waitFor(() => expect(lines(each.rows)).toEqual(each.grouped));
    const menu = await openMenu(/^Filter$/);
    expect(
      within(menu).queryByRole("menuitemradio", { name: "all" }),
    ).not.toBeInTheDocument();
  });

  it("offers a Category column, off until Display switches it on, empty for No category", async () => {
    stubServer();
    renderAt(each.path, each.panel);
    await screen.findByRole("gridcell", { name: each.rows[0] });
    const grid = screen.getByRole("grid");
    expect(
      within(grid).queryByRole("columnheader", { name: /^Category/ }),
    ).toBeNull();

    const menu = await openMenu(/^Display/);
    await userEvent.click(
      within(menu).getByRole("menuitemcheckbox", { name: "Category" }),
    );
    await userEvent.keyboard("{Escape}");

    const header = within(grid).getByRole("columnheader", {
      name: /^Category/,
    });
    const column = [...(header.parentElement?.children ?? [])].indexOf(header);
    const cellOf = (name: string) =>
      screen.getByRole("gridcell", { name }).closest("tr")?.children[column];
    expect(cellOf(each.planning[0] ?? "")).toHaveTextContent("Planning");
    expect(cellOf(each.rows[each.rows.length - 1] ?? "")).toHaveTextContent(
      /^$/,
    );
  });
});
