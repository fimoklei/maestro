import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DialogFold } from "./dialog-fold";

describe("DialogFold", () => {
  it("folds its rows shut under a heading button named by label and count", async () => {
    render(
      <DialogFold
        label="New in this release"
        count={2}
        note="not added"
        items={[
          { name: "wizard", url: "https://github.com/acme/harness/wizard" },
          { name: "brief", url: null },
        ]}
      />,
    );

    const heading = screen.getByRole("heading", { level: 3 });
    const fold = within(heading).getByRole("button", {
      name: "New in this release · 2",
    });
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(within(heading).getByText("not added")).toBeInTheDocument();
    const list = document.getElementById(
      fold.getAttribute("aria-controls") ?? "",
    ) as HTMLElement;
    expect(list).not.toBeVisible();

    await userEvent.click(fold);

    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(list).toBeVisible();
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["wizard", "brief"]);
  });

  it("links a row to its GitHub page only where it has one", async () => {
    render(
      <DialogFold
        label="Unchanged"
        count={2}
        note={null}
        items={[
          { name: "wizard", url: "https://github.com/acme/harness/wizard" },
          { name: "brief", url: null },
        ]}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Unchanged · 2" }),
    );

    expect(
      screen.getByRole("link", { name: "View wizard on GitHub" }),
    ).toHaveAttribute("href", "https://github.com/acme/harness/wizard");
    expect(
      screen.queryByRole("link", { name: "View brief on GitHub" }),
    ).toBeNull();
  });
});
