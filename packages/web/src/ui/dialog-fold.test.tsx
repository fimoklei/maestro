import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DialogFold } from "./dialog-fold";

describe("DialogFold", () => {
  it("folds its rows shut under its heading and note", () => {
    render(
      <DialogFold
        heading="New in this release (2)"
        note="not added"
        items={[
          { name: "wizard", url: "https://github.com/acme/harness/wizard" },
          { name: "brief", url: null },
        ]}
      />,
    );

    const fold = screen.getByRole("group") as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    expect(
      within(fold).getByRole("heading", {
        level: 3,
        name: "New in this release (2)",
      }),
    ).toBeInTheDocument();
    expect(within(fold).getByText("not added")).toBeInTheDocument();
    expect(
      within(fold)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["wizard", "brief"]);
  });

  it("links a row to its GitHub page only where it has one", () => {
    render(
      <DialogFold
        heading="Unchanged (2)"
        note={null}
        items={[
          { name: "wizard", url: "https://github.com/acme/harness/wizard" },
          { name: "brief", url: null },
        ]}
      />,
    );

    expect(
      screen.getByRole("link", { name: "View wizard on GitHub" }),
    ).toHaveAttribute("href", "https://github.com/acme/harness/wizard");
    expect(
      screen.queryByRole("link", { name: "View brief on GitHub" }),
    ).toBeNull();
  });
});
