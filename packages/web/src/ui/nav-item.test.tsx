import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NavItem } from "./nav-item";

describe("NavItem", () => {
  it("presses in with the press motion", () => {
    render(<NavItem label="Skills" />);
    expect(screen.getByRole("button", { name: "Skills" })).toHaveAttribute(
      "data-motion",
      "press",
    );
  });

  it("renders a button carrying its label", () => {
    render(<NavItem label="Deploy-state" />);
    expect(
      screen.getByRole("button", { name: "Deploy-state" }),
    ).toBeInTheDocument();
  });

  it("calls onClick when activated", async () => {
    const onClick = vi.fn();
    render(<NavItem label="Inventory" onClick={onClick} />);
    await userEvent.click(screen.getByRole("button", { name: "Inventory" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("marks the active item with aria-current=page", () => {
    const { rerender } = render(<NavItem label="Compose" />);
    expect(screen.getByRole("button", { name: "Compose" })).not.toHaveAttribute(
      "aria-current",
    );
    rerender(<NavItem label="Compose" active />);
    expect(screen.getByRole("button", { name: "Compose" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("keeps no icon slot where the item has no icon", () => {
    // A Settings page row is text only, and an empty slot shifts it one gap.
    render(<NavItem label="Appearance" />);
    expect(
      screen.getByRole("button", { name: "Appearance" }).children,
    ).toHaveLength(1);
  });

  it("does not call onClick when disabled", async () => {
    const onClick = vi.fn();
    render(<NavItem label="Inventory" onClick={onClick} disabled />);
    await userEvent.click(screen.getByRole("button", { name: "Inventory" }));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Inventory" })).toBeDisabled();
  });
});
