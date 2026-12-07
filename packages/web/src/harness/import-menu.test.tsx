import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../ui/button";
import { ImportMenu } from "./import-menu";

function renderMenu() {
  const onOpen = vi.fn();
  render(
    <ImportMenu
      trigger={<Button variant="quiet">Import</Button>}
      onOpen={onOpen}
    />,
  );
  return onOpen;
}

describe("ImportMenu", () => {
  it("lands on Import skills when Down Arrow opens it", async () => {
    renderMenu();

    screen.getByRole("button", { name: "Import" }).focus();
    await userEvent.keyboard("{ArrowDown}");

    expect(
      await screen.findByRole("menuitem", { name: "Import skills" }),
    ).toHaveFocus();
  });

  it("offers Import skills, then Import prompts", async () => {
    renderMenu();

    await userEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["Import skills", "Import prompts"]);
  });

  it.each([
    ["Import skills", "import-skills"],
    ["Import prompts", "import-prompts"],
  ])("opens the %s dialog", async (item, dialog) => {
    const onOpen = renderMenu();

    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    await userEvent.click(screen.getByRole("menuitem", { name: item }));

    expect(onOpen).toHaveBeenCalledWith(dialog);
  });
});
