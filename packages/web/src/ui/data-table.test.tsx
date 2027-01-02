import type { SortingState } from "@tanstack/react-table";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeTimeouts, hoverOpen, measureAs, passTime } from "../test-utils";
import { createDataTableColumns, DataTable } from "./data-table";

type Fruit = { name: string; colour: string };

const fruits: Fruit[] = [
  { name: "pear", colour: "green" },
  { name: "apple", colour: "red" },
  { name: "cherry", colour: "dark red" },
];

const columns = createDataTableColumns<Fruit>((helper) => [
  helper.accessor("name", { header: "Name", enableSorting: true }),
  helper.accessor("colour", { header: "Colour", enableSorting: false }),
]);

function SortingFruitTable(
  props: Partial<React.ComponentProps<typeof DataTable<Fruit>>>,
) {
  const [sorting, setSorting] = useState<SortingState>([]);
  return (
    <DataTable
      sorting={{ state: sorting, onChange: setSorting }}
      marked={() => null}
      arriving={false}
      settled={null}
      label="Fruit table"
      columns={columns}
      data={fruits}
      getRowId={(fruit) => fruit.name}
      selection={{
        label: "Pick",
        rowLabel: (fruit) => `Pick ${fruit.name}`,
        selected: new Set(),
        onToggle: () => {},
      }}
      {...props}
    />
  );
}

function renderTable(
  props: Partial<React.ComponentProps<typeof DataTable<Fruit>>> = {},
) {
  return render(
    <>
      <button type="button">Before</button>
      <SortingFruitTable {...props} />
      <button type="button">After</button>
    </>,
  );
}

const styledColumns = createDataTableColumns<Fruit>((helper) => [
  helper.accessor("colour", {
    header: "Colour",
    meta: { className: "text-gray-12", align: "end" },
  }),
]);

const unfolded = { collapsed: new Set<string>(), onToggle: () => {} };

// The fold state lives with the caller; this host keeps it as a screen does.
function FoldingFruitTable() {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  return (
    <DataTable
      sorting={{ state: [], onChange: () => {} }}
      marked={() => null}
      arriving={false}
      settled={null}
      label="Fruit table"
      columns={columns}
      data={fruits}
      getRowId={(fruit) => fruit.name}
      selection={{
        label: "Pick",
        rowLabel: (fruit) => `Pick ${fruit.name}`,
        selected: new Set(),
        onToggle: () => {},
      }}
      groups={{
        key: (fruit) => (fruit.colour.includes("red") ? "Red" : "Green"),
        order: ["Red", "Green"],
        collapsed,
        onToggle: (key) =>
          setCollapsed((current) =>
            current.has(key)
              ? new Set([...current].filter((each) => each !== key))
              : new Set([...current, key]),
          ),
      }}
    />
  );
}

const grid = (name = "Fruit table") => screen.getByRole("grid", { name });

function activeRowName(): string | null {
  const id = grid().getAttribute("aria-activedescendant");
  if (id === null) return null;
  const row = document.getElementById(id);
  return row === null
    ? null
    : (within(row).getAllByRole("gridcell")[1]?.textContent ?? null);
}

function bodyNames(): string[] {
  const [, ...rows] = within(grid()).getAllByRole("row");
  return rows.map(
    (row) => within(row).getAllByRole("gridcell")[1]?.textContent ?? "",
  );
}

describe("DataTable", () => {
  it("keeps a column's value styling off its header, not its alignment", () => {
    renderTable({ columns: styledColumns });

    const header = screen.getByRole("columnheader", { name: "Colour" });
    expect(header).toHaveClass("text-gray-11", "text-right");
    expect(header).not.toHaveClass("text-gray-12");
    expect(screen.getByRole("gridcell", { name: "green" })).toHaveClass(
      "text-gray-12",
      "text-right",
    );
  });

  it("renders a named grid with one row per item under its column headers", () => {
    renderTable();

    expect(
      within(grid()).getByRole("columnheader", { name: /name/i }),
    ).toBeInTheDocument();
    expect(bodyNames()).toEqual(["pear", "apple", "cherry"]);
  });

  it("is one Tab stop: the rows' own controls are reached with the arrows", async () => {
    renderTable();

    await userEvent.click(screen.getByRole("button", { name: "Before" }));
    await userEvent.tab();
    expect(grid()).toHaveFocus();

    await userEvent.tab();
    // Past the sortable Name header, the next stop leaves the table.
    expect(within(grid()).getByRole("button", { name: /name/i })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("moves the active row with the arrow keys, Home and End", async () => {
    renderTable();
    act(() => grid().focus());

    expect(activeRowName()).toBe("pear");
    await userEvent.keyboard("{ArrowDown}");
    expect(activeRowName()).toBe("apple");
    await userEvent.keyboard("{End}");
    expect(activeRowName()).toBe("cherry");
    await userEvent.keyboard("{ArrowDown}");
    expect(activeRowName()).toBe("cherry");
    await userEvent.keyboard("{Home}");
    expect(activeRowName()).toBe("pear");
  });

  it("opens the active row on Enter", async () => {
    const onRowOpen = vi.fn();
    renderTable({ onRowOpen });
    act(() => grid().focus());

    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(onRowOpen).toHaveBeenCalledWith(fruits[1]);
  });

  it("opens a row on a click anywhere in it, but not on a click on its own control", async () => {
    const onRowOpen = vi.fn();
    renderTable({ onRowOpen });

    await userEvent.click(screen.getByRole("gridcell", { name: "red" }));
    expect(onRowOpen).toHaveBeenCalledWith(fruits[1]);

    await userEvent.click(screen.getByRole("checkbox", { name: "Pick pear" }));
    expect(onRowOpen).toHaveBeenCalledTimes(1);
  });

  it("rings the pressed row, not the previous one, while the press focuses the grid", async () => {
    renderTable({ onRowOpen: () => {} });
    await userEvent.click(screen.getByRole("gridcell", { name: "green" }));
    screen.getByRole("button", { name: "After" }).focus();

    await userEvent.pointer({
      keys: "[MouseLeft>]",
      target: screen.getByRole("gridcell", { name: "dark red" }),
    });

    expect(activeRowName()).toBe("cherry");
  });

  it("toggles the active row on Space, and a row from its checkbox", async () => {
    const onToggle = vi.fn();
    renderTable({
      selection: {
        label: "Pick",
        rowLabel: (fruit) => `Pick ${fruit.name}`,
        selected: new Set(),
        onToggle,
      },
    });
    act(() => grid().focus());

    await userEvent.keyboard(" ");
    expect(onToggle).toHaveBeenCalledWith(fruits[0]);

    await userEvent.click(
      screen.getByRole("checkbox", { name: "Pick cherry" }),
    );
    expect(onToggle).toHaveBeenLastCalledWith(fruits[2]);
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it("marks the chosen rows as selected", () => {
    renderTable({
      selection: {
        label: "Pick",
        rowLabel: (fruit) => `Pick ${fruit.name}`,
        selected: new Set(["apple"]),
        onToggle: () => {},
      },
    });

    const [, pear, apple] = within(grid()).getAllByRole("row");
    expect(apple).toHaveAttribute("aria-selected", "true");
    expect(pear).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("checkbox", { name: "Pick apple" })).toBeChecked();
  });

  it("selects every shown row from the header, and clears them once all are chosen", async () => {
    const onSetSelected = vi.fn();
    const selection = {
      label: "Pick",
      allLabel: "Pick all",
      rowLabel: (fruit: Fruit) => `Pick ${fruit.name}`,
      onToggle: () => {},
      onSetSelected,
    };
    const { rerender } = render(
      <DataTable
        sorting={{ state: [], onChange: () => {} }}
        marked={() => null}
        arriving={false}
        settled={null}
        label="Fruit table"
        columns={columns}
        data={fruits}
        getRowId={(fruit) => fruit.name}
        selection={{ ...selection, selected: new Set(["apple"]) }}
      />,
    );

    const all = screen.getByRole("checkbox", { name: "Pick all" });
    expect(all).toHaveAttribute("aria-checked", "mixed");
    await userEvent.click(all);
    expect(onSetSelected).toHaveBeenLastCalledWith(fruits, true);

    rerender(
      <DataTable
        sorting={{ state: [], onChange: () => {} }}
        marked={() => null}
        arriving={false}
        settled={null}
        label="Fruit table"
        columns={columns}
        data={fruits}
        getRowId={(fruit) => fruit.name}
        selection={{
          ...selection,
          selected: new Set(fruits.map((fruit) => fruit.name)),
        }}
      />,
    );
    expect(all).toBeChecked();
    await userEvent.click(all);
    expect(onSetSelected).toHaveBeenLastCalledWith(fruits, false);
  });

  it("selects every shown row with Control or Command plus A", async () => {
    const onSetSelected = vi.fn();
    renderTable({
      selection: {
        label: "Pick",
        allLabel: "Pick all",
        rowLabel: (fruit) => `Pick ${fruit.name}`,
        selected: new Set(),
        onToggle: () => {},
        onSetSelected,
      },
    });
    act(() => grid().focus());

    await userEvent.keyboard("{Control>}a{/Control}");
    expect(onSetSelected).toHaveBeenLastCalledWith(fruits, true);
    await userEvent.keyboard("{Meta>}a{/Meta}");
    expect(onSetSelected).toHaveBeenCalledTimes(2);
  });

  it("toggles the active row with X, as with Space", async () => {
    const onToggle = vi.fn();
    renderTable({
      selection: {
        label: "Pick",
        rowLabel: (fruit) => `Pick ${fruit.name}`,
        selected: new Set(),
        onToggle,
      },
    });
    act(() => grid().focus());

    await userEvent.keyboard("{ArrowDown}x");
    expect(onToggle).toHaveBeenCalledWith(fruits[1]);
  });

  it("selects a range with Shift, from the last row toggled", async () => {
    const onToggle = vi.fn();
    const onSetSelected = vi.fn();
    // One session, so the held Shift carries into the next click.
    const user = userEvent.setup();
    renderTable({
      selection: {
        label: "Pick",
        rowLabel: (fruit) => `Pick ${fruit.name}`,
        selected: new Set(),
        onToggle,
        onSetSelected,
      },
    });

    await user.click(screen.getByRole("checkbox", { name: "Pick pear" }));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Pick cherry" }));
    await user.keyboard("{/Shift}");

    expect(onSetSelected).toHaveBeenCalledWith(fruits, true);
    expect(onToggle).toHaveBeenCalledTimes(1);

    act(() => grid().focus());
    await user.keyboard("{Home}{Shift>}{ArrowDown} {/Shift}");
    expect(onSetSelected).toHaveBeenLastCalledWith(
      [fruits[1], fruits[2]],
      true,
    );
  });

  it("keeps the loaded order until a header is pressed, then sorts both ways", async () => {
    renderTable();
    const header = within(grid()).getByRole("columnheader", { name: /name/i });

    expect(header).toHaveAttribute("aria-sort", "none");
    await userEvent.click(within(header).getByRole("button"));
    expect(bodyNames()).toEqual(["apple", "cherry", "pear"]);
    expect(header).toHaveAttribute("aria-sort", "ascending");

    await userEvent.click(within(header).getByRole("button"));
    expect(bodyNames()).toEqual(["pear", "cherry", "apple"]);
    expect(header).toHaveAttribute("aria-sort", "descending");
  });

  it("hides a column the reader switched off", () => {
    renderTable({ columnVisibility: { colour: false } });

    expect(
      within(grid()).queryByRole("columnheader", { name: "Colour" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("gridcell", { name: "red" }),
    ).not.toBeInTheDocument();
  });

  // #1184: Harness hides columns on a narrow panel and passes none once wide.
  it("shows every column again once no visibility is passed", () => {
    const table = (columnVisibility?: { colour: boolean }) => (
      <DataTable
        sorting={{ state: [], onChange: () => {} }}
        marked={() => null}
        arriving={false}
        settled={null}
        label="Fruit table"
        columns={columns}
        data={fruits}
        getRowId={(fruit) => fruit.name}
        columnVisibility={columnVisibility}
      />
    );
    const { rerender } = render(table({ colour: false }));
    rerender(table());

    expect(
      within(grid()).getByRole("columnheader", { name: "Colour" }),
    ).toBeInTheDocument();
  });

  it("draws skeleton rows in place of the data while loading, and says it is busy", () => {
    renderTable({ loading: true, skeletonRows: 4 });

    expect(grid()).toHaveAttribute("aria-busy", "true");
    expect(within(grid()).getAllByRole("row")).toHaveLength(5);
    expect(screen.queryByText("pear")).not.toBeInTheDocument();
  });

  it("puts rows under a header per group, naming the group and its count", () => {
    renderTable({
      groups: {
        ...unfolded,
        key: (fruit) => (fruit.colour.includes("red") ? "Red" : "Green"),
        order: ["Red", "Green"],
      },
    });

    const [, redHeader, apple, cherry, greenHeader, pear] = within(
      grid(),
    ).getAllByRole("row");
    expect(redHeader).toHaveTextContent("Red 2");
    expect(greenHeader).toHaveTextContent("Green 1");
    expect(apple).toHaveTextContent("apple");
    expect(cherry).toHaveTextContent("cherry");
    expect(pear).toHaveTextContent("pear");
  });

  it("draws a group that holds no rows as its message, with no count", () => {
    renderTable({
      groups: {
        ...unfolded,
        key: (fruit) => (fruit.colour.includes("red") ? "Red" : "Green"),
        order: ["Red", "Green", "Blue", "Yellow"],
        message: (key) => (key === "Blue" ? "No blue fruit yet." : null),
        messageText: (key) => (key === "Blue" ? "No blue fruit yet." : null),
      },
    });

    const rows = within(grid()).getAllByRole("row");
    expect(rows).toHaveLength(8);
    expect(rows[6]).toHaveTextContent(/^Blue$/);
    expect(rows[7]).toHaveTextContent("No blue fruit yet.");
    // A group with no rows and nothing to say is not drawn.
    expect(screen.queryByText("Yellow")).not.toBeInTheDocument();
  });

  it("stands a group named without a heading on its rows alone", () => {
    renderTable({
      groups: {
        ...unfolded,
        key: (fruit) => (fruit.colour.includes("red") ? "Red" : "Green"),
        order: ["Red", "Green"],
        withoutHeading: ["Red"],
      },
    });

    const [, apple, cherry, greenHeader, pear, ...rest] = within(
      grid(),
    ).getAllByRole("row");
    expect(apple).toHaveTextContent("apple");
    expect(cherry).toHaveTextContent("cherry");
    expect(greenHeader).toHaveTextContent(/^Green 1$/);
    expect(pear).toHaveTextContent("pear");
    expect(rest).toEqual([]);
  });

  it("gives a group named without a heading its heading while it holds only a message", () => {
    renderTable({
      data: [],
      groups: {
        ...unfolded,
        key: (fruit) => fruit.colour,
        order: ["Blue"],
        withoutHeading: ["Blue"],
        message: () => "No blue fruit yet.",
        messageText: () => "No blue fruit yet.",
      },
    });

    const [, heading, message] = within(grid()).getAllByRole("row");
    expect(heading).toHaveTextContent(/^Blue$/);
    expect(message).toHaveTextContent("No blue fruit yet.");
  });

  it("never folds away the rows of a group named without a heading", () => {
    renderTable({
      groups: {
        ...unfolded,
        collapsed: new Set(["Red", "Green"]),
        key: (fruit) => (fruit.colour.includes("red") ? "Red" : "Green"),
        order: ["Red", "Green"],
        withoutHeading: ["Red"],
      },
    });

    expect(screen.getByText("apple")).toBeInTheDocument();
    expect(screen.queryByText("pear")).not.toBeInTheDocument();
  });

  it("draws its message groups when no row is shown", () => {
    renderTable({
      data: [],
      groups: {
        ...unfolded,
        key: (fruit) => fruit.colour,
        order: ["Blue"],
        message: () => "No blue fruit yet.",
        messageText: () => "No blue fruit yet.",
      },
    });

    expect(screen.getByText("No blue fruit yet.")).toBeInTheDocument();
  });

  it("collapses a group from its header, and the cursor skips its rows", async () => {
    render(<FoldingFruitTable />);
    const collapse = screen.getByRole("button", { name: "Collapse Red" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(collapse);

    expect(screen.queryByText("apple")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand Red" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // The header keeps its count, so a folded group still says what it holds.
    expect(within(grid()).getAllByRole("row")[1]).toHaveTextContent("Red 2");
    act(() => grid().focus());
    expect(activeRowName()).toBe("pear");

    await userEvent.click(screen.getByRole("button", { name: "Expand Red" }));
    expect(screen.getByText("apple")).toBeInTheDocument();
  });

  it("puts a group's meta on its header", () => {
    renderTable({
      groups: {
        ...unfolded,
        key: (fruit) => (fruit.colour.includes("red") ? "Red" : "Green"),
        order: ["Red", "Green"],
        meta: (key) => (key === "Red" ? "Ripe" : null),
      },
    });

    const [, redHeader, , , greenHeader] = within(grid()).getAllByRole("row");
    expect(redHeader).toHaveTextContent("Red 2Ripe");
    expect(greenHeader).toHaveTextContent(/^Green 1$/);
  });

  it("draws a row's read-only sub-rows under it, its cells under their columns", async () => {
    const onRowOpen = vi.fn();
    renderTable({
      onRowOpen,
      subRows: (fruit) =>
        fruit.name === "pear"
          ? [
              { id: "skin", cells: { name: "skin", colour: "speckled" } },
              { id: "core", cells: { name: "core" } },
            ]
          : [],
    });

    expect(bodyNames()).toEqual(["pear", "skin", "core", "apple", "cherry"]);
    const skin = screen.getByRole("gridcell", { name: "speckled" });
    expect(skin.closest("tr")).not.toHaveAttribute("aria-selected");

    // Read-only: a click opens nothing, and the cursor walks past.
    await userEvent.click(skin);
    expect(onRowOpen).not.toHaveBeenCalled();
    act(() => grid().focus());
    expect(activeRowName()).toBe("pear");
    await userEvent.keyboard("{ArrowDown}");
    expect(activeRowName()).toBe("apple");
  });

  it("widens a sub-row's cell over the empty cells after it", () => {
    renderTable({
      subRows: (fruit) =>
        fruit.name === "pear"
          ? [
              { id: "skin", cells: { name: "skin", colour: "speckled" } },
              { id: "core", cells: { name: "core" } },
            ]
          : [],
    });

    expect(screen.getByRole("gridcell", { name: "skin" })).not.toHaveAttribute(
      "colspan",
    );
    expect(screen.getByRole("gridcell", { name: "core" })).toHaveAttribute(
      "colspan",
      "2",
    );
  });

  it("moves the active row across a group header without stopping on it", async () => {
    renderTable({
      groups: {
        ...unfolded,
        key: (fruit) => (fruit.colour.includes("red") ? "Red" : "Green"),
        order: ["Red", "Green"],
      },
    });
    act(() => grid().focus());

    expect(activeRowName()).toBe("apple");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(activeRowName()).toBe("pear");
  });

  it("keeps the rows' keys off a group name that holds a tooltip", async () => {
    const onRowOpen = vi.fn();
    renderTable({
      onRowOpen,
      groups: {
        ...unfolded,
        key: (fruit) => (fruit.colour.includes("red") ? "Red" : "Green"),
        order: ["Red", "Green"],
        tooltip: (key) => (key === "Red" ? "Picked today" : null),
      },
    });
    const name = within(grid()).getByText("Red");
    act(() => name.focus());

    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(name).toHaveFocus();
    expect(onRowOpen).not.toHaveBeenCalled();
  });

  it("reports the rows in the order it shows them, after a sort", async () => {
    const onRowOrderChange = vi.fn();
    renderTable({ onRowOrderChange });

    expect(onRowOrderChange).toHaveBeenLastCalledWith([
      "pear",
      "apple",
      "cherry",
    ]);

    await userEvent.click(
      within(
        within(grid()).getByRole("columnheader", { name: /name/i }),
      ).getByRole("button"),
    );

    expect(onRowOrderChange).toHaveBeenLastCalledWith([
      "apple",
      "cherry",
      "pear",
    ]);
  });

  it("moves its active row to the row opened from outside", () => {
    const { rerender } = renderTable({ openRowId: null });

    rerender(
      <DataTable
        sorting={{ state: [], onChange: () => {} }}
        marked={() => null}
        arriving={false}
        settled={null}
        label="Fruit table"
        columns={columns}
        data={fruits}
        getRowId={(fruit) => fruit.name}
        selection={{
          label: "Pick",
          rowLabel: (fruit) => `Pick ${fruit.name}`,
          selected: new Set(),
          onToggle: () => {},
        }}
        openRowId="cherry"
      />,
    );
    act(() => grid().focus());

    expect(activeRowName()).toBe("cherry");
  });

  it("ignores a click or a key from a menu a cell opened outside the table", async () => {
    // React bubbles a portal's events through the cell that rendered it.
    const onRowOpen = vi.fn();
    const withPortal = createDataTableColumns<Fruit>((helper) => [
      helper.accessor("name", { header: "Name" }),
      helper.display({
        id: "menu",
        header: "Menu",
        cell: ({ row }) =>
          createPortal(
            <div role="menu" tabIndex={-1} aria-label={`${row.id} menu`}>
              {row.id} item
            </div>,
            document.body,
          ),
      }),
    ]);
    render(
      <DataTable
        sorting={{ state: [], onChange: () => {} }}
        marked={() => null}
        arriving={false}
        settled={null}
        label="Fruit table"
        columns={withPortal}
        data={fruits}
        getRowId={(fruit) => fruit.name}
        onRowOpen={onRowOpen}
      />,
    );

    await userEvent.click(screen.getByText("apple item"));
    act(() => screen.getByRole("menu", { name: "apple menu" }).focus());
    await userEvent.keyboard("{Enter}");

    expect(onRowOpen).not.toHaveBeenCalled();
  });

  it("keeps the cursor when a press lands in a menu a cell opened outside the table", async () => {
    const withPortal = createDataTableColumns<Fruit>((helper) => [
      helper.accessor("name", { header: "Name" }),
      helper.display({
        id: "menu",
        header: "Menu",
        cell: ({ row }) =>
          createPortal(<div role="menu">{row.id} item</div>, document.body),
      }),
    ]);
    render(
      <DataTable
        sorting={{ state: [], onChange: () => {} }}
        marked={() => null}
        arriving={false}
        settled={null}
        label="Fruit table"
        columns={withPortal}
        data={fruits}
        getRowId={(fruit) => fruit.name}
        onRowOpen={() => {}}
      />,
    );

    await userEvent.pointer({
      keys: "[MouseLeft>]",
      target: screen.getByText("cherry item"),
    });
    act(() => grid().focus());

    const active = document.getElementById(
      grid().getAttribute("aria-activedescendant") ?? "",
    );
    expect(active?.querySelector('[role="gridcell"]')?.textContent).toBe(
      "pear",
    );
  });
});

type Plant = {
  name: string;
  colour: string;
  origin: string;
  status: string;
};

const plants: Plant[] = [
  { name: "fern", colour: "green", origin: "Chile", status: "Good" },
];

// Widths in spacing steps of 0.25rem: Colour 10rem, Origin 6rem, Status 8rem,
// and the name, without a width, 8rem.
const plantColumns = createDataTableColumns<Plant>((helper) => [
  helper.accessor("name", { header: "Name" }),
  helper.accessor("colour", {
    header: "Colour",
    meta: { width: 40, priority: 1 },
  }),
  helper.accessor("origin", {
    header: "Origin",
    meta: { width: 24, priority: 2 },
  }),
  helper.accessor("status", { header: "Status", meta: { width: 32 } }),
]);

let reportWidth: (px: number) => void = () => {};

function stubResizeObserver() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        reportWidth = (width) =>
          callback(
            [{ contentRect: { width } } as ResizeObserverEntry],
            this as unknown as ResizeObserver,
          );
      }
      observe() {}
      disconnect() {}
    },
  );
}

type PlantsProps = Partial<React.ComponentProps<typeof DataTable<Plant>>>;

const plantsTable = (props: PlantsProps = {}) => (
  <div>
    <DataTable
      sorting={{ state: [], onChange: () => {} }}
      marked={() => null}
      arriving={false}
      settled={null}
      label="Plant table"
      columns={plantColumns}
      data={plants}
      getRowId={(plant) => plant.name}
      {...props}
    />
  </div>
);

function renderPlants(props: PlantsProps = {}) {
  stubResizeObserver();
  return render(plantsTable(props));
}

const headers = () =>
  within(screen.getByRole("grid", { name: "Plant table" }))
    .getAllByRole("columnheader")
    .map((header) => header.textContent);

describe("DataTable column priority", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("hides the lowest priority first once the shown columns plus 8rem no longer fit", () => {
    renderPlants();

    act(() => reportWidth(512));
    expect(headers()).toEqual(["Name", "Colour", "Origin", "Status"]);
    act(() => reportWidth(511));
    expect(headers()).toEqual(["Name", "Origin", "Status"]);
    act(() => reportWidth(351));
    expect(headers()).toEqual(["Name", "Status"]);
  });

  it("counts the 2rem checkbox column of a selectable table", () => {
    renderPlants({
      selection: {
        label: "Pick",
        rowLabel: (plant) => `Pick ${plant.name}`,
        selected: new Set(),
        onToggle: () => {},
      },
    });

    act(() => reportWidth(544));
    expect(headers()).toEqual(["Pick", "Name", "Colour", "Origin", "Status"]);
    act(() => reportWidth(543));
    expect(headers()).toEqual(["Pick", "Name", "Origin", "Status"]);
  });

  it("never hides a column without a priority", () => {
    renderPlants();

    act(() => reportWidth(100));

    expect(headers()).toEqual(["Name", "Status"]);
  });

  it("shows a hidden column again once the table widens", () => {
    renderPlants();

    act(() => reportWidth(300));
    act(() => reportWidth(600));

    expect(headers()).toEqual(["Name", "Colour", "Origin", "Status"]);
  });

  it("counts only the columns Display leaves on, and keeps a switched-off one off when wide", () => {
    renderPlants({ columnVisibility: { origin: false } });

    act(() => reportWidth(416));
    expect(headers()).toEqual(["Name", "Colour", "Status"]);
    act(() => reportWidth(1200));
    expect(headers()).toEqual(["Name", "Colour", "Status"]);
  });

  // #1931: opening the detail pane narrows the table in the same commit; a
  // frame drawn before the resize report squeezed the name to nothing.
  it("refits the columns on a render that narrowed the table, before any resize report", () => {
    let px = 600;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () => new DOMRect(0, 0, px, 0),
    );
    const { rerender } = renderPlants();
    expect(headers()).toEqual(["Name", "Colour", "Origin", "Status"]);

    px = 300;
    rerender(plantsTable({ openRowId: "fern" }));

    expect(headers()).toEqual(["Name", "Status"]);
  });

  // #1184: a span over a hidden column adds an empty one that takes width.
  it("spans a full-width row over the shown columns only", () => {
    renderPlants({
      groups: {
        ...unfolded,
        key: () => "Ferns",
        order: ["Ferns", "Mosses"],
        message: (key) => (key === "Mosses" ? "No mosses." : null),
        messageText: (key) => (key === "Mosses" ? "No mosses." : null),
      },
    });

    act(() => reportWidth(300));

    const groupHeader = within(grid("Plant table"))
      .getByText("Ferns")
      .closest("td, th");
    const message = within(grid("Plant table"))
      .getByText("No mosses.")
      .closest("td");
    expect(groupHeader).toHaveAttribute("colspan", "2");
    expect(message).toHaveAttribute("colspan", "2");
  });

  it("lets a sized name take the rest once no column without a width shows", () => {
    stubResizeObserver();
    render(
      <div>
        <DataTable
          sorting={{ state: [], onChange: () => {} }}
          marked={() => null}
          arriving={false}
          settled={null}
          label="Plant table"
          columns={createDataTableColumns<Plant>((helper) => [
            helper.accessor("name", { header: "Name", meta: { width: 40 } }),
            helper.accessor("colour", {
              header: "Colour",
              meta: { priority: 1 },
            }),
            helper.accessor("status", {
              header: "Status",
              meta: { width: 32 },
            }),
          ])}
          data={plants}
          getRowId={(plant) => plant.name}
        />
      </div>,
    );
    const name = () => screen.getByRole("columnheader", { name: "Name" });

    // Name 10rem, Colour its 8rem, Status 8rem.
    act(() => reportWidth(416));
    expect(headers()).toEqual(["Name", "Colour", "Status"]);
    expect(name().style.width).not.toBe("");
    act(() => reportWidth(415));
    expect(headers()).toEqual(["Name", "Status"]);
    expect(name().style.width).toBe("");
  });

  it("frees a wide column's width once hiding is spent, so the table still fits", () => {
    stubResizeObserver();
    render(
      <div>
        <DataTable
          sorting={{ state: [], onChange: () => {} }}
          marked={() => null}
          arriving={false}
          settled={null}
          label="Plant table"
          columns={createDataTableColumns<Plant>((helper) => [
            helper.accessor("name", { header: "Name" }),
            helper.accessor("colour", {
              header: "Colour",
              meta: { width: 40, priority: 1 },
            }),
            helper.accessor("status", {
              header: "Status",
              meta: { width: 62 },
            }),
            helper.accessor("origin", {
              header: "Origin",
              meta: { width: 10 },
            }),
          ])}
          data={plants}
          getRowId={(plant) => plant.name}
        />
      </div>,
    );
    const width = (name: string) =>
      screen.getByRole("columnheader", { name }).style.width;

    // Name 8rem, Colour 10rem, Status 15.5rem, Origin 2.5rem.
    act(() => reportWidth(575));
    expect(headers()).toEqual(["Name", "Status", "Origin"]);
    expect(width("Status")).not.toBe("");
    // Hiding is spent: Status shares what is left with the name.
    act(() => reportWidth(415));
    expect(headers()).toEqual(["Name", "Status", "Origin"]);
    expect(width("Status")).toBe("");
    // A column no wider than the name's 8rem keeps its width.
    expect(width("Origin")).not.toBe("");
    act(() => reportWidth(416));
    expect(width("Status")).not.toBe("");
  });
});

describe("DataTable name column", () => {
  const named = createDataTableColumns<Fruit>((helper) => [
    {
      ...helper.accessor("name", { header: "Name" }),
      name: (fruit) => fruit.name,
    },
    helper.accessor("colour", { header: "Colour" }),
  ]);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reveals a shortened name in full through the tooltip, said once", async () => {
    measureAs(300, 100);
    renderTable({ columns: named });

    const name = within(grid()).getByText("cherry");
    await hoverOpen(name);

    const tooltip = await screen.findByRole("tooltip", { hidden: true });
    expect(tooltip).toHaveTextContent("cherry");
    expect(name).not.toHaveAttribute("title");
    expect(name).not.toHaveAccessibleDescription();
    expect(
      within(grid()).getByRole("gridcell", { name: "cherry" }),
    ).toBeInTheDocument();
  });

  it("shows no tooltip for a name that fits", async () => {
    measureAs(100, 100);
    renderTable({ columns: named });

    const name = within(grid()).getByText("cherry");
    fakeTimeouts();
    await userEvent.hover(name);
    passTime(500);

    expect(screen.queryByRole("tooltip", { hidden: true })).toBeNull();
    expect(name).not.toHaveAttribute("title");
  });
});
