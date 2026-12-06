import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnchoredFloat } from "./anchored-float";

function renderFloat(open: boolean) {
  return render(
    <AnchoredFloat
      open={open}
      width="menu"
      anchor={<button type="button">No category</button>}
    >
      <ul aria-label="Categories">
        <li>Planning</li>
      </ul>
    </AnchoredFloat>,
  );
}

describe("AnchoredFloat", () => {
  it("floats in from the side it opened on", () => {
    renderFloat(true);

    const float = screen.getByRole("dialog");
    expect(float).toHaveAttribute("data-motion", "float-in");
    expect(float).toHaveAttribute("data-side", "bottom");
  });

  it("shows only the control while closed", () => {
    renderFloat(false);

    expect(
      screen.queryByRole("list", { name: "Categories" }),
    ).not.toBeInTheDocument();
  });
});
