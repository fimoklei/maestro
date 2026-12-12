import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { sentence } from "../test-utils";
import type { NoticeContent } from "../ui/notice";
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
  it("sets the skill name in the UI font, not mono", () => {
    renderDialog();

    const name = screen.getByText("research", { selector: "dd" });
    expect(name).toHaveClass("font-ui");
    expect(name).not.toHaveClass("font-mono");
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

  it("opens with focus on Cancel", async () => {
    renderDialog();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );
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

  // The guarantee sits under the folder: the dialog names no branch (#1731).
  it("shows the folder it replaces, and its guarantee", () => {
    renderDialog();

    expect(
      screen.getByText(".apm/skills/research", { selector: "dd" }),
    ).toHaveAccessibleDescription(
      "If the next release changes before you confirm, nothing is discarded.",
    );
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

  it("states a refusal inside the dialog", () => {
    renderDialog({
      discardError: {
        level: "error",
        label: "Change already proposed",
        message:
          "Nothing was discarded. Select Re-read Harness to see the skill as it is now.",
      },
    });

    expect(screen.getByText("Change already proposed")).toBeInTheDocument();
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

    it("says it replaces the prompt file and names no deployed copies", () => {
      renderPrompt();

      expect(
        screen.getByText(
          sentence(
            "This replaces the prompt file in your clone with its copy in the next release. You can't recover your changes.",
          ),
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Deployed copies/)).not.toBeInTheDocument();
    });

    it("shows the prompt and its file as facts", () => {
      renderPrompt();

      expect(screen.getByText("Prompt")).toBeInTheDocument();
      expect(screen.getByText("File")).toBeInTheDocument();
      expect(
        screen.getByText(".maestro/prompts/pr-review.md"),
      ).toBeInTheDocument();
    });
  });
});
