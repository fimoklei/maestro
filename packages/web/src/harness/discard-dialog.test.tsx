import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { expectDescription, sentence } from "../test-utils";
import type { NoticeContent } from "../ui/notice";
import { plainText } from "../ui/phrase";
import { discardBody } from "./dialog-copy";
import { type DiscardCheck, DiscardDialog } from "./discard-dialog";

const READ: DiscardCheck = { kind: "read", effect: "replaced" };

const renderDialog = (
  overrides: {
    discarding?: boolean;
    discardError?: NoticeContent | null;
    check?: DiscardCheck;
  } = {},
) =>
  render(
    <DiscardDialog
      type="skill"
      name="research"
      path=".apm/skills/research"
      check={overrides.check ?? READ}
      onClose={vi.fn()}
      onConfirm={vi.fn()}
      discarding={overrides.discarding ?? false}
      discardError={overrides.discardError ?? null}
    />,
  );

describe("DiscardDialog", () => {
  it("names the skill in its title only", () => {
    renderDialog();

    expect(
      screen.getByRole("heading", { name: "Discard change for research" }),
    ).toBeVisible();
    expect(screen.queryByText("Skill")).not.toBeInTheDocument();
    expect(screen.queryByText("research", { selector: "dd" })).toBeNull();
  });

  it("shares its verb with the confirm button", () => {
    renderDialog();

    expect(
      screen.getByRole("dialog", { name: "Discard change for research" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Discard change" }),
    ).toBeInTheDocument();
  });

  it("says what replaces the folder, what is lost and what stays", () => {
    renderDialog();

    expect(
      screen.getByText(
        sentence(
          "This replaces the skill folder in your clone with its copy in the next release. You can't recover your changes.",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("says what stays in the same paragraph as what changes", () => {
    const { changes, stays } = discardBody("skill", "replaced");
    renderDialog();

    expectDescription(
      screen.getByRole("dialog"),
      `${plainText(changes)} ${plainText(stays ?? "")}`,
    );
    expect(stays).not.toBeNull();
  });

  it("shows the folder it replaces, and names no branch", () => {
    renderDialog();

    expect(
      screen.getByText(".apm/skills/research", { selector: "dd" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Default branch")).toBeNull();
    expect(screen.queryByText("main")).toBeNull();
  });

  it("reads as pending while the discard runs", () => {
    renderDialog({ discarding: true });

    expect(screen.getByRole("button", { name: "Discarding…" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  describe("a prompt", () => {
    const renderPrompt = () =>
      render(
        <DiscardDialog
          type="prompt"
          name="pr-review"
          path=".maestro/prompts/pr-review.md"
          check={READ}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          discarding={false}
          discardError={null}
        />,
      );

    it("shows its file as a fact", () => {
      renderPrompt();

      expect(screen.getByText("File")).toBeInTheDocument();
      expect(
        screen.getByText(".maestro/prompts/pr-review.md"),
      ).toBeInTheDocument();
    });
  });
});
