import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DIALOG_LIST, DialogRow } from "./dialog-row";

const consent = (overrides = {}) => ({
  label: "Discard local edits in ~/.claude/skills",
  sentence: "tdd has local edits. This update replaces them.",
  checked: false,
  disabled: false,
  onToggle: vi.fn(),
  ...overrides,
});

const row = (props: Partial<Parameters<typeof DialogRow>[0]> = {}) =>
  render(
    <ul className={DIALOG_LIST}>
      <DialogRow
        lead={null}
        name="tdd"
        trailing={null}
        under={null}
        consent={[]}
        tone="neutral"
        {...props}
      />
    </ul>,
  );

describe("DialogRow", () => {
  it("shows the name, then its one trailing value", () => {
    row({ trailing: <span>Changed</span> });

    expect(screen.getByRole("listitem")).toHaveTextContent(/^tddChanged$/);
  });

  it("draws its consent directly under the row, unchecked, its cost as the box's description", () => {
    row({ trailing: <span>Changed</span>, consent: [consent()] });

    const box = screen.getByRole("checkbox", {
      name: "Discard local edits in ~/.claude/skills",
    });
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(
      "tdd has local edits. This update replaces them.",
    );
    const item = screen.getByRole("listitem");
    expect(item).toHaveTextContent(
      /^tddChangedDiscard local edits in ~\/\.claude\/skillstdd has local edits/,
    );
  });

  it("draws one consent per copy under the row, in order", () => {
    row({
      consent: [
        consent(),
        consent({ label: "Discard local edits in ~/.agents/skills" }),
      ],
    });

    expect(
      within(screen.getByRole("listitem"))
        .getAllByRole("checkbox")
        .map((box) => box.closest("label, div")?.textContent),
    ).toHaveLength(2);
    expect(
      screen.getByRole("checkbox", {
        name: "Discard local edits in ~/.agents/skills",
      }),
    ).not.toBeChecked();
  });

  it("hands a press on the consent box to its owner", async () => {
    const onToggle = vi.fn();
    row({ consent: [consent({ onToggle })] });

    await userEvent.click(screen.getByRole("checkbox"));

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("holds the consent box while the action runs", () => {
    row({ consent: [consent({ disabled: true })] });

    expect(screen.getByRole("checkbox")).toBeDisabled();
  });

  it("keeps a choice under its line", () => {
    row({
      lead: <input type="checkbox" aria-label="brief" />,
      under: <input type="radio" aria-label="Claude Code" />,
    });

    const item = screen.getByRole("listitem");
    const line = within(item).getByText("tdd").parentElement;
    expect(line?.contains(within(item).getByRole("checkbox"))).toBe(true);
    expect(line?.contains(within(item).getByRole("radio"))).toBe(false);
  });
});
