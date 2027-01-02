import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DIALOG_LIST, DialogRow, type RowProblem } from "./dialog-row";
import type { Problem } from "./notice";

const consent = (overrides = {}) => ({
  label: "Discard local edits in ~/.claude/skills",
  sentence: "tdd has local edits. This update replaces them.",
  checked: false,
  disabled: false,
  onToggle: vi.fn(),
  ...overrides,
});

const PROBLEM = {
  tone: "failed" as const,
  label: "Skill folder in the way",
  message: "Rename the folder, then deploy again.",
  detail: "A hand-made skill folder uses this name.",
};

const silent = (notice: Problem): RowProblem => ({
  notice,
  trigger: "silent",
  id: undefined,
});

const row = (props: Partial<Parameters<typeof DialogRow>[0]> = {}) =>
  render(
    <ul className={DIALOG_LIST}>
      <DialogRow
        lead={null}
        name="tdd"
        trailing={null}
        problem={null}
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

  it.each([
    ["failed", "✕"],
    ["attention", "⚠"],
  ] as const)(
    "states a %s problem under the name: heading, message, cause",
    (tone, glyph) => {
      row({ problem: silent({ ...PROBLEM, tone }) });

      expect(screen.getByRole("listitem").textContent).toBe(
        `tdd${glyph}Skill folder in the wayRename the folder, then deploy again.A hand-made skill folder uses this name.`,
      );
    },
  );

  it("announces no problem and leaves out the whole-run sentence", () => {
    row({ problem: silent({ ...PROBLEM, wholeRun: "No item landed." }) });

    expect(screen.getByText(PROBLEM.message)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("listitem")).not.toHaveTextContent(
      "No item landed.",
    );
  });

  it("keeps the row's action on the name's line, outside the problem", () => {
    row({
      problem: silent(PROBLEM),
      trailing: <button type="button">Overwrite and deploy</button>,
    });

    const line = screen.getByText("tdd").parentElement;
    expect(line).toContainElement(
      screen.getByRole("button", { name: "Overwrite and deploy" }),
    );
    expect(line).not.toContainElement(screen.getByText(PROBLEM.label));
  });

  it("leaves the inline step of space under a problem, and a plain row's own space without one", () => {
    const padding = () =>
      screen.getByText("tdd").parentElement?.parentElement?.className;
    const { unmount } = row({ problem: silent(PROBLEM) });
    expect(padding()).toContain("pb-inline");
    unmount();

    row();
    expect(padding()).toContain("pb-tight");
  });

  it("states the problem before the choice it asks for", () => {
    row({
      problem: silent({ ...PROBLEM, tone: "attention" }),
      under: <input type="radio" aria-label="Claude Code" />,
    });

    expect(
      screen
        .getByText(PROBLEM.message)
        .compareDocumentPosition(screen.getByRole("radio")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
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
