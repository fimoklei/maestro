import type { LocalEditsRefusal, LocalEditsSkill } from "@maestro/core";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { localEditsProblem } from "../harness/import-notice-copy";
import { describedWords, expectTooltipCause, shownWords } from "../test-utils";
import { ImportLocalEditsDialog } from "./import-local-edits-dialog";

const refusedAs = (
  refusal: LocalEditsRefusal,
  ...names: string[]
): LocalEditsSkill[] => names.map((name) => ({ name, refusal }));

const renderDialog = (state: {
  skills: LocalEditsSkill[];
  outcomes: LocalEditsSkill[] | null;
}) =>
  render(
    <ImportLocalEditsDialog
      targetName="…/me/project"
      {...state}
      checked={new Set()}
      checksChanged={false}
      onToggle={vi.fn()}
      selections={new Map()}
      onSelect={vi.fn()}
      isRunning={false}
      failure={null}
      onCancel={vi.fn()}
      onConfirm={vi.fn()}
    />,
  );

const reportOf = (outcomes: LocalEditsSkill[]) =>
  renderDialog({ skills: outcomes, outcomes });

const rowsOf = (group: string) =>
  within(screen.getByRole("region", { name: group }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

const TDD = { name: "tdd", refusal: null };
const UNREADABLE = localEditsProblem("source-unreadable");
const FOREIGN = localEditsProblem("deployed-copy");

describe("ImportLocalEditsDialog", () => {
  it("states a refused copy in the list as in the Report", () => {
    const skills = [...refusedAs("source-unreadable", "review"), TDD];
    const listed = renderDialog({ skills, outcomes: null });
    const box = screen.getByRole("checkbox", { name: "review" });
    expect(box).toHaveAccessibleDescription(describedWords(UNREADABLE));
    expect(box).toHaveAttribute("aria-disabled", "true");
    box.focus();
    expect(box).toHaveFocus();
    const inList = box.closest("li")?.textContent;
    listed.unmount();

    reportOf(skills);

    expect(inList).toBe(`review✕${shownWords(UNREADABLE)}`);
    expect(rowsOf("Not imported · 1")).toEqual([inList]);
  });

  it("states one cause that stopped every copy once, in a bar over the names", () => {
    reportOf(refusedAs("source-unreadable", "review", "docs"));

    expect(screen.getByRole("alert")).toHaveTextContent(
      `✕${UNREADABLE.label}${UNREADABLE.wholeRun} ${UNREADABLE.message}`,
    );
    expect(rowsOf("Not imported · 2")).toEqual(["review", "docs"]);
  });

  it("never says that nothing was imported or copied once a copy landed", () => {
    reportOf([
      TDD,
      ...refusedAs("source-unreadable", "review", "docs"),
      ...refusedAs("source-changed", "lint"),
      ...refusedAs("deployed-copy", "brief"),
    ]);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(rowsOf("Not imported · 4")).toEqual([
      `review, docs✕${shownWords(UNREADABLE)}`,
      `lint✕${shownWords(localEditsProblem("source-changed"))}`,
      `brief✕${shownWords(FOREIGN)}`,
    ]);
    expect(screen.getByRole("dialog")).not.toHaveTextContent(
      /nothing was (imported|copied)/i,
    );
  });

  it("keeps a row per cause where two causes left nothing imported", () => {
    reportOf([
      ...refusedAs("source-unreadable", "review"),
      ...refusedAs("deployed-copy", "brief"),
    ]);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(rowsOf("Not imported · 2")).toEqual([
      `review✕${shownWords(UNREADABLE)}`,
      `brief✕${shownWords(FOREIGN)}`,
    ]);
  });

  // The check re-reads on tab return; its failure must not hide the running import.
  it("keeps the running confirm, and ✕ described by it, when the check fails mid-run", () => {
    render(
      <ImportLocalEditsDialog
        targetName="…/me/project"
        skills={[{ name: "tdd", refusal: null }]}
        checked={new Set(["tdd"])}
        checksChanged={false}
        onToggle={vi.fn()}
        selections={new Map()}
        onSelect={vi.fn()}
        isRunning
        outcomes={null}
        failure={{
          level: "error",
          label: "Local edits not checked",
          message: "Close this dialog, then open it again.",
        }}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expectTooltipCause(
      screen.getAllByRole("button", { name: "Close" })[0] as HTMLElement,
      "Importing…",
    );
  });
});
