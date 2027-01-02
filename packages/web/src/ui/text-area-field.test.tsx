import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TextAreaField } from "./text-area-field";

describe("TextAreaField", () => {
  it("names the text area with its visible label", () => {
    render(<TextAreaField label="Prompt text" value="" onChange={() => {}} />);

    const area = screen.getByRole("textbox", { name: "Prompt text" });
    expect(area.tagName).toBe("TEXTAREA");
    expect(area).not.toHaveClass("outline-none");
  });

  it("draws a control in the label's place, still naming the text area by the word", () => {
    render(
      <TextAreaField
        label={{
          name: "Example",
          control: <button type="button">Switch</button>,
        }}
        value=""
        onChange={() => {}}
      />,
    );

    expect(
      screen.getByRole("textbox", { name: "Example" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Switch" })).toBeInTheDocument();
    expect(screen.queryByText("Example")).toBeNull();
  });

  it("states a refusal under the text area and marks it invalid", () => {
    render(
      <TextAreaField
        label="Prompt text"
        error="Enter the prompt text."
        value=""
        onChange={() => {}}
      />,
    );

    const area = screen.getByRole("textbox");
    expect(area).toBeInvalid();
    expect(area).toHaveAccessibleDescription(/Enter the prompt text\./);
  });

  it("hands each edit to its owner", async () => {
    const onChange = vi.fn();
    render(<TextAreaField label="Prompt text" value="" onChange={onChange} />);

    await userEvent.type(screen.getByRole("textbox"), "a");

    expect(onChange).toHaveBeenCalledWith("a");
  });
});
