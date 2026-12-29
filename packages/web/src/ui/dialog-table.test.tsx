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
          {
            key: "research",
            cells: ["research", "Addition", "Grace"],
            problem: null,
          },
          { key: "tdd", cells: ["tdd", "Edit", "Ada"], problem: null },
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
    ).toEqual(["research", "Addition", "Grace"]);
    expect(second).toHaveTextContent(/^tddEditAda$/);
  });

  it("states a row's problem under it across every column, and announces nothing", () => {
    render(
      <DialogTable
        label="Pending release"
        heading={null}
        placement="panel"
        columns={[
          { name: "Skill", width: null },
          { name: "Change", width: 24 },
        ]}
        rows={[
          {
            key: "tdd",
            cells: ["tdd", "Edit"],
            problem: {
              tone: "attention",
              label: "Check the skill",
              message: "The description is empty.",
            },
          },
          { key: "zoom", cells: ["zoom", "Edit"], problem: null },
        ]}
      />,
    );

    const [, , under, next] = screen.getAllByRole("row");
    const cell = within(under as HTMLElement).getByRole("cell");
    expect(cell).toHaveTextContent(
      /^⚠Check the skillThe description is empty\.$/,
    );
    expect(cell).toHaveAttribute("colspan", "2");
    expect(next).toHaveTextContent(/^zoomEdit$/);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps a text cell on one line with its full text on hover", () => {
    table();

    const author = screen.getByRole("cell", { name: "Grace" });
    expect(author).toHaveAttribute("title", "Grace");
    expect(author).toHaveClass("truncate");
  });
});
