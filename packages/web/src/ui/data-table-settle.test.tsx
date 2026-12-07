import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeTimeouts, passTime } from "../test-utils";
import { createDataTableColumns, DataTable } from "./data-table";
import { StatusBadge } from "./status-badge";
import { reading, type StatusReading } from "./status-reading";

type Fruit = { name: string; status: StatusReading };

const fruits: Fruit[] = [
  { name: "pear", status: reading("Ripe", "good") },
  { name: "apple", status: reading("Bruised", "attention") },
  { name: "cherry", status: reading("Rotten", "failed") },
  { name: "plum", status: reading("Not picked", "neutral") },
  { name: "fig", status: reading("Not checked", "unknown") },
];

const columns = createDataTableColumns<Fruit>((helper) => [
  helper.accessor("name", { header: "Name" }),
  {
    ...helper.accessor("status", {
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge reading={row.original.status} busy={false} />
      ),
    }),
    status: (fruit) => fruit.status,
  },
]);

type Settled = { rows: readonly string[]; cue: number };

function Table({ settled = null }: { settled?: Settled | null }) {
  return (
    <DataTable
      label="Fruit table"
      columns={columns}
      data={fruits}
      getRowId={(fruit) => fruit.name}
      arriving={false}
      settled={settled}
    />
  );
}

const row = (name: string) => {
  const cell = within(
    screen.getByRole("grid", { name: "Fruit table" }),
  ).getByText(name);
  const tr = cell.closest("tr");
  if (tr === null) throw new Error(`no row for ${name}`);
  return tr;
};
const motion = (name: string) => row(name).getAttribute("data-motion");
const glow = (name: string) => row(name).getAttribute("data-motion-glow");

afterEach(() => {
  vi.useRealTimers();
});

describe("DataTable row-settle", () => {
  it("marks every settled row at once and no other", () => {
    const { rerender } = render(<Table />);

    rerender(<Table settled={{ rows: ["pear", "apple"], cue: 1 }} />);

    expect(motion("pear")).toBe("row-settle");
    expect(motion("apple")).toBe("row-settle");
    expect(motion("cherry")).toBeNull();
  });

  it("glows in the row's own family, and never for a neutral or unknown reading", () => {
    const { rerender } = render(<Table />);

    rerender(
      <Table
        settled={{ rows: ["pear", "apple", "cherry", "plum", "fig"], cue: 1 }}
      />,
    );

    expect(glow("pear")).toBe("good");
    expect(glow("apple")).toBe("attention");
    expect(glow("cherry")).toBe("failed");
    expect(motion("plum")).toBe("row-settle");
    expect(glow("plum")).toBeNull();
    expect(motion("fig")).toBe("row-settle");
    expect(glow("fig")).toBeNull();
  });

  it("marks a row that mounts while its settle runs, as a row a write added", () => {
    render(<Table settled={{ rows: ["pear"], cue: 1 }} />);

    expect(motion("pear")).toBe("row-settle");
  });

  it("drops the mark once the glow has run, and a second write on the row glows again", () => {
    fakeTimeouts();
    const { rerender } = render(<Table />);
    rerender(<Table settled={{ rows: ["pear"], cue: 1 }} />);

    passTime(1600);
    expect(motion("pear")).toBeNull();

    rerender(<Table settled={{ rows: ["pear"], cue: 2 }} />);
    expect(motion("pear")).toBe("row-settle");
  });

  it("keeps a row glowing while a later write settles another row", () => {
    fakeTimeouts();
    const { rerender } = render(<Table />);
    rerender(<Table settled={{ rows: ["pear"], cue: 1 }} />);
    passTime(800);

    rerender(<Table settled={{ rows: ["apple"], cue: 2 }} />);

    expect(motion("pear")).toBe("row-settle");
    passTime(800);
    expect(motion("pear")).toBeNull();
    expect(motion("apple")).toBe("row-settle");
  });

  it("restarts the glow when a second write lands on a row still glowing", () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    });
    const { rerender } = render(<Table />);
    rerender(<Table settled={{ rows: ["pear"], cue: 1 }} />);
    passTime(1000);

    rerender(<Table settled={{ rows: ["pear"], cue: 2 }} />);

    passTime(16);
    expect(motion("pear")).toBe("row-settle");
    passTime(1000);
    expect(motion("pear")).toBe("row-settle");
    passTime(600);
    expect(motion("pear")).toBeNull();
  });
});
