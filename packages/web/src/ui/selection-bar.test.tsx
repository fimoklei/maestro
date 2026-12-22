import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { stubResizeObserver } from "../test-utils";
import { SelectionBar } from "./selection-bar";

function stubRowWidths(widths: { needed: number; room: number }) {
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(
    () => widths.needed,
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
    () => widths.room,
  );
}

describe("SelectionBar", () => {
  it("is named by its count and carries the actions on the selection", () => {
    render(
      <SelectionBar count={3} onClear={() => {}}>
        <button type="button">Deploy skills</button>
      </SelectionBar>,
    );

    const bar = screen.getByRole("group", { name: "3 selected" });
    expect(bar).toContainElement(
      screen.getByRole("button", { name: "Deploy skills" }),
    );
    expect(bar).not.toHaveTextContent(/hidden/);
  });

  it("says how many chosen rows the filter keeps off screen", () => {
    render(
      <SelectionBar count={3} hiddenCount={1} onClear={() => {}}>
        {null}
      </SelectionBar>,
    );

    expect(screen.getByRole("group")).toHaveTextContent(
      "· 1 hidden by the filter",
    );
  });

  it("takes two rows when its contents do not fit one", () => {
    stubRowWidths({ needed: 420, room: 360 });
    render(
      <SelectionBar count={3} onClear={() => {}}>
        <button type="button">Deploy skills</button>
      </SelectionBar>,
    );

    expect(screen.getByRole("group")).toHaveAttribute("data-rows", "two");
  });

  it("stays on one row while its contents fit, however narrow the window", () => {
    stubRowWidths({ needed: 300, room: 300 });
    render(
      <SelectionBar count={3} onClear={() => {}}>
        <button type="button">Set category</button>
      </SelectionBar>,
    );

    expect(screen.getByRole("group")).toHaveAttribute("data-rows", "one");
  });

  it("decides again when its panel changes width", () => {
    const resize = stubResizeObserver();
    const widths = { needed: 420, room: 360 };
    stubRowWidths(widths);
    render(
      <SelectionBar count={3} onClear={() => {}}>
        <button type="button">Deploy skills</button>
      </SelectionBar>,
    );

    widths.room = 800;
    act(() => resize(800));

    expect(screen.getByRole("group")).toHaveAttribute("data-rows", "one");
  });

  it("tabs through two rows in the order they show, the close button first", () => {
    stubRowWidths({ needed: 420, room: 360 });
    render(
      <SelectionBar count={3} onClear={() => {}}>
        <button type="button">Deploy skills</button>
      </SelectionBar>,
    );

    expect(
      screen
        .getAllByRole("button")
        .map(
          (button) => button.getAttribute("aria-label") ?? button.textContent,
        ),
    ).toEqual(["Clear selection", "Deploy skills"]);
  });

  it("keeps focus on the same button when the bar changes rows", () => {
    const resize = stubResizeObserver();
    const widths = { needed: 420, room: 800 };
    stubRowWidths(widths);
    render(
      <SelectionBar count={3} onClear={() => {}}>
        <button type="button">Deploy skills</button>
      </SelectionBar>,
    );

    for (const name of ["Clear selection", "Deploy skills"]) {
      const button = screen.getByRole("button", { name });
      for (const room of [360, 800]) {
        act(() => button.focus());
        widths.room = room;
        act(() => resize(room));
        expect(screen.getByRole("button", { name })).toBe(button);
        expect(button).toHaveFocus();
      }
    }
  });

  it("rises in as a float", () => {
    render(
      <SelectionBar count={1} onClear={() => {}}>
        {null}
      </SelectionBar>,
    );

    expect(screen.getByRole("group")).toHaveAttribute(
      "data-motion",
      "float-in",
    );
  });

  it("clears the selection", async () => {
    const onClear = vi.fn();
    render(
      <SelectionBar count={1} onClear={onClear}>
        {null}
      </SelectionBar>,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Clear selection" }),
    );
    expect(onClear).toHaveBeenCalledOnce();
  });
});
