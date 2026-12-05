import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DialogTable } from "./dialog-table";

describe("DialogTable", () => {
  const table = () =>
    render(
      <DialogTable
        label="Pending release"
        heading={{ label: "Pending release", count: 2 }}
        placement="panel"
        columns={[
          { name: "Skill", width: null },
          { name: "Change", width: 24 },
          { name: "Author", width: 18 },
        ]}
        rows={[
          { key: "research", cells: ["research", "Added", "Grace"] },
          { key: "tdd", cells: ["tdd", "Changed", "Ada"] },
        ]}
      />,
    );

  it("heads its columns with one header row of names", () => {
    table();

    const grid = screen.getByRole("table", { name: "Pending release" });
    expect(
      within(grid)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Skill", "Change", "Author"]);
  });

  it("heads the table with its group's name and count", () => {
    table();

    expect(
      screen.getByRole("heading", { level: 3, name: "Pending release · 2" }),
    ).toBeInTheDocument();
  });

  it("shows each row's values under their columns, in order", () => {
    table();

    const [, first, second] = screen.getAllByRole("row");
    expect(
      within(first as HTMLElement)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["research", "Added", "Grace"]);
    expect(second).toHaveTextContent(/^tddChangedAda$/);
  });
});
