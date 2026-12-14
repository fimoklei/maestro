import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { floatHolding, focusByKeyboard, sentence } from "../test-utils";
import { createDataTableColumns, DataTable } from "./data-table";
import { DataTableCard } from "./data-table-card";
import { placeFocus } from "./focus-origin";
import { link, phrase } from "./phrase";
import { reading } from "./status-reading";

type Seed = { name: string; ripe: boolean };

const seeds: Seed[] = [
  { name: "pear", ripe: true },
  { name: "apple", ripe: false },
];

const RIPE = reading("Ripe", "good");
const GREEN = reading("Green", "attention");

const statusOf = (seed: Seed) => (seed.ripe ? RIPE : GREEN);

function seedColumns({
  keyboard = { status: true, origin: true },
  appleCard = true,
}: {
  keyboard?: { status: boolean; origin: boolean };
  appleCard?: boolean;
} = {}) {
  return createDataTableColumns<Seed>((helper) => [
    helper.accessor("name", { header: "Name" }),
    {
      ...helper.display({
        id: "status",
        header: "Status",
        cell: ({ row }) => statusOf(row.original).word,
      }),
      card: {
        keyboard: keyboard.status,
        content: (seed: Seed) =>
          seed.name === "apple" && !appleCard
            ? null
            : {
                reading: statusOf(seed),
                value: <span>v1.0.0</span>,
                body: [`The ${seed.name} is ${statusOf(seed).word}.`],
                readAge: "Read just now",
              },
      },
    },
    {
      ...helper.display({
        id: "origin",
        header: "Origin",
        cell: () => "Orchard",
      }),
      card: {
        keyboard: keyboard.origin,
        content: (seed: Seed) => ({
          reading: statusOf(seed),
          body: [`The ${seed.name} grew in the orchard.`],
          readAge: null,
        }),
      },
    },
  ]);
}

function renderSeeds(
  props: Partial<React.ComponentProps<typeof DataTable<Seed>>> = {},
) {
  return render(
    <DataTable
      sorting={{ state: [], onChange: () => {} }}
      marked={() => null}
      arriving={false}
      settled={null}
      label="Seed table"
      columns={seedColumns()}
      data={seeds}
      getRowId={(seed) => seed.name}
      {...props}
    />,
  );
}

const grid = () => screen.getByRole("grid", { name: "Seed table" });
const rowOf = (name: string) =>
  within(grid())
    .getAllByRole("row")
    .find((row) => within(row).queryByText(name) !== null) as HTMLElement;

const follows = (a: Node, b: Node) =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

afterEach(() => {
  vi.useRealTimers();
});

describe("DataTable — a declared card", () => {
  it("opens to the pointer after 400 ms with the badge, value, body and read age in that order", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderSeeds();

    fireEvent.pointerEnter(within(rowOf("pear")).getByText("Ripe"), {
      pointerType: "mouse",
    });
    act(() => vi.advanceTimersByTime(399));
    expect(screen.queryByText("The pear is Ripe.")).toBeNull();
    act(() => vi.advanceTimersByTime(1));

    const badge = screen.getAllByText("Ripe").at(-1) as HTMLElement;
    const value = screen.getByText("v1.0.0");
    const body = screen.getByText(sentence("The pear is Ripe."));
    const age = screen.getByText("Read just now");
    expect(follows(badge, value)).toBe(true);
    expect(follows(value, body)).toBe(true);
    expect(follows(body, age)).toBe(true);
  });

  it("closes 150 ms after the pointer leaves", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderSeeds();
    const trigger = within(rowOf("pear")).getByText("Ripe");

    fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(400));
    fireEvent.pointerLeave(trigger, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(149));
    expect(screen.getByText("The pear is Ripe.")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText("The pear is Ripe.")).toBeNull();
  });

  it("toggles on a tap", () => {
    renderSeeds();
    const trigger = within(rowOf("apple")).getByText("Green");

    fireEvent.pointerUp(trigger, { pointerType: "touch" });
    expect(screen.getByText("The apple is Green.")).toBeInTheDocument();
    fireEvent.pointerUp(trigger, { pointerType: "touch" });
    expect(screen.queryByText("The apple is Green.")).toBeNull();
  });

  it("opens the active row's keyboard card at once, and only the first shown one", () => {
    renderSeeds();

    focusByKeyboard(grid());

    expect(screen.getByText("The pear is Ripe.")).toBeInTheDocument();
    expect(screen.queryByText("The pear grew in the orchard.")).toBeNull();
    expect(screen.queryByText("The apple is Green.")).toBeNull();
  });

  it("opens the keyboard card on the active row only while the grid holds focus, and moves it with the row", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderSeeds();
    expect(screen.queryByText("The pear is Ripe.")).toBeNull();

    focusByKeyboard(grid());
    expect(screen.getByText("The pear is Ripe.")).toBeInTheDocument();

    fireEvent.keyDown(grid(), { key: "ArrowDown" });
    act(() => vi.advanceTimersByTime(150));
    expect(screen.getByText("The apple is Green.")).toBeInTheDocument();
    expect(screen.queryByText("The pear is Ripe.")).toBeNull();

    act(() => grid().blur());
    act(() => vi.advanceTimersByTime(150));
    expect(screen.queryByText("The apple is Green.")).toBeNull();
  });

  it("keeps the keyboard card closed when focus follows a pointer press, until a key moves the cursor", () => {
    renderSeeds();

    // A press elsewhere, such as a detail pane's ✕, hands focus back to the grid.
    fireEvent.pointerDown(document.body, { pointerType: "mouse" });
    act(() => grid().focus());
    expect(screen.queryByText("The pear is Ripe.")).toBeNull();

    fireEvent.keyDown(grid(), { key: "ArrowDown" });
    expect(screen.getByText("The apple is Green.")).toBeInTheDocument();
  });

  it("keeps the keyboard card closed when the cockpit places focus after a key, until a key moves the cursor", () => {
    renderSeeds();

    fireEvent.keyDown(document.body, { key: "Enter" });
    act(() => placeFocus(grid()));
    expect(grid()).toHaveFocus();
    expect(screen.queryByText("The pear is Ripe.")).toBeNull();

    fireEvent.keyDown(grid(), { key: "ArrowDown" });
    expect(screen.getByText("The apple is Green.")).toBeInTheDocument();
  });

  it("opens the next keyboard card while the first one's column is hidden", () => {
    renderSeeds({ columnVisibility: { status: false } });

    focusByKeyboard(grid());

    expect(
      screen.getByText("The pear grew in the orchard."),
    ).toBeInTheDocument();
  });

  it("never opens a pointer-only card on the active row", () => {
    renderSeeds({
      columns: seedColumns({ keyboard: { status: false, origin: false } }),
    });

    focusByKeyboard(grid());

    expect(screen.queryByText("The pear is Ripe.")).toBeNull();
    expect(screen.queryByText("The pear grew in the orchard.")).toBeNull();
  });

  it("draws a cell without a card when its row declares none", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderSeeds({ columns: seedColumns({ appleCard: false }) });

    fireEvent.pointerEnter(within(rowOf("apple")).getByText("Green"), {
      pointerType: "mouse",
    });
    act(() => vi.advanceTimersByTime(400));

    expect(screen.queryByText("The apple is Green.")).toBeNull();
  });

  it("draws a card without a reading as its body alone, then its facts", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderSeeds({
      columns: createDataTableColumns<Seed>((helper) => [
        helper.accessor("name", { header: "Name" }),
        {
          ...helper.display({
            id: "box",
            header: "Box",
            cell: () => "Crate",
          }),
          card: {
            keyboard: false,
            content: (seed: Seed) => ({
              body: [`The ${seed.name} ships in a crate.`],
              facts: [
                { label: "Weight", value: "2 kg" },
                { label: "Route", value: "orchard/north → market" },
              ],
              readAge: null,
            }),
          },
        },
      ]),
    });

    fireEvent.pointerEnter(within(rowOf("pear")).getByText("Crate"), {
      pointerType: "mouse",
    });
    act(() => vi.advanceTimersByTime(400));

    const body = screen.getByText("The pear ships in a crate.");
    const card = floatHolding(body);
    expect(card.textContent?.startsWith("The pear ships")).toBe(true);
    const labels = within(card).getAllByRole("term");
    expect(labels.map((label) => label.textContent)).toEqual([
      "Weight",
      "Route",
    ]);
    expect(follows(body, labels[0] as HTMLElement)).toBe(true);
    expect(
      within(card)
        .getAllByRole("definition")
        .map((value) => value.textContent),
    ).toEqual(["2 kg", "orchard/north → market"]);
  });
});

describe("DataTableCard", () => {
  it("reads a linked sentence as its words, since a card holds no control", () => {
    render(
      <DataTableCard
        content={{
          body: [
            phrase`See it on the ${link("Harness screen", { pathname: "/harness", state: null })}.`,
          ],
          readAge: null,
        }}
        focused
        ownsEscape={false}
      >
        <span>trigger</span>
      </DataTableCard>,
    );

    const line = screen.getByText(sentence("See it on the Harness screen."));
    expect(within(floatHolding(line)).queryByRole("link")).toBeNull();
  });
});
