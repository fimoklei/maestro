import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChoiceCards } from "./choice-cards";

const OPTIONS = [
  { value: "patch", label: "Patch", detail: "v1.2.4" },
  { value: "minor", label: "Minor", detail: "v1.3.0" },
  { value: "major", label: "Major", detail: "v2.0.0" },
] as const;

const cards = (onChange = vi.fn()) =>
  render(
    <ChoiceCards
      label="Version step"
      options={OPTIONS}
      value="minor"
      onChange={onChange}
      note="Suggested: v1.3.0."
    />,
  );

describe("ChoiceCards", () => {
  it("offers each option as a radio named by its word and described by its value", () => {
    cards();

    const group = screen.getByRole("group", { name: "Version step" });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((radio) => radio.getAttribute("value"))).toEqual([
      "patch",
      "minor",
      "major",
    ]);
    const major = within(group).getByRole("radio", { name: "Major" });
    expect(major).toHaveAccessibleDescription("v2.0.0");
    expect(within(group).getByText("v2.0.0")).toHaveClass("font-mono");
    expect(within(group).getByText("v2.0.0")).toHaveAttribute(
      "translate",
      "no",
    );
  });

  it("checks the chosen option and reports a new pick", async () => {
    const onChange = vi.fn();
    cards(onChange);

    expect(screen.getByRole("radio", { name: "Minor" })).toBeChecked();
    await userEvent.click(screen.getByText("Major"));
    expect(onChange).toHaveBeenCalledWith("major");
  });

  it("states the note under the cards", () => {
    cards();

    const note = screen.getByText("Suggested: v1.3.0.");
    expect(
      screen
        .getByRole("radio", { name: "Major" })
        .compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
