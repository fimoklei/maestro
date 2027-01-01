import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { expectTooltipCause } from "../test-utils";
import { Dialog, type DialogProps, type DialogRun } from "./dialog";

type DialogAction = NonNullable<DialogProps["action"]>;
type WithAction = Extract<DialogRun, { action: DialogAction }>;
// The run is given whole, or the footer action stays and only its phase moves.
type Overrides = Partial<Omit<DialogProps, keyof DialogRun>> &
  (Partial<WithAction> | Exclude<DialogRun, WithAction>);

import { Select } from "./select";

const action = (overrides: Partial<DialogAction> = {}): DialogAction => ({
  label: "Restore skill",
  verb: "restore",
  tone: "primary",
  unavailable: null,
  onRun: vi.fn(),
  ...overrides,
});

const renderDialog = (overrides: Overrides = {}) =>
  render(
    <Dialog
      title="Restore research"
      version={null}
      announce={false}
      phase="idle"
      action={action()}
      failure={null}
      description={null}
      fieldsChanged={false}
      onClose={vi.fn()}
      band={null}
      below={null}
      {...overrides}
    >
      {overrides.children ?? <p>Body sentence.</p>}
    </Dialog>,
  );

// Radix registers its outside listener on the next tick, and dismisses on
// pointerdown.
const clickOutside = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  fireEvent.pointerDown(document.body);
  fireEvent.click(document.body);
};

function Host() {
  const [open, setOpen] = useState(false);
  const [landed, setLanded] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Opener
      </button>
      {landed ? <Landing /> : null}
      {open ? (
        <Dialog
          title="Import a skill"
          version={null}
          announce={false}
          phase="idle"
          action={action({
            label: "Import skill",
            onRun: () => {
              setOpen(false);
              setLanded(true);
            },
          })}
          failure={null}
          description={null}
          fieldsChanged={false}
          band={null}
          below={null}
          onClose={() => setOpen(false)}
        >
          <p>Body sentence.</p>
        </Dialog>
      ) : null}
    </>
  );
}

function Landing() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h2 ref={ref} tabIndex={-1}>
      code-review
    </h2>
  );
}

function RoundsHost({
  field,
  onClose = vi.fn(),
}: {
  field: boolean;
  onClose?: () => void;
}) {
  const [reported, setReported] = useState(true);
  return (
    <Dialog
      title="Import prompts"
      version={null}
      announce={reported}
      {...(reported
        ? {
            phase: "outcome",
            action: null,
            again: {
              label: "Import another prompt",
              onRun: () => setReported(false),
            },
          }
        : { phase: "idle", action: action({ label: "Import prompt" }) })}
      failure={null}
      description={null}
      fieldsChanged={false}
      band={null}
      below={null}
      onClose={onClose}
    >
      {reported ? null : field ? (
        <input aria-label="Name" />
      ) : (
        <input type="file" hidden />
      )}
    </Dialog>
  );
}

describe("Dialog", () => {
  it("titles the panel and offers Cancel and the action, with no ✕", () => {
    renderDialog();

    expect(
      screen.getByRole("dialog", { name: "Restore research" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Restore research" }),
    ).toBeInTheDocument();
    const buttons = screen.getAllByRole("button").map((b) => b.textContent);
    expect(buttons).toEqual(["Cancel", "Restore skill"]);
  });

  it("sets its description under the title, before the body, and is described by it", () => {
    renderDialog({ description: <>Restores research to the release.</> });

    const description = screen.getByText("Restores research to the release.");
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "Restores research to the release.",
    );
    expect(
      screen
        .getByRole("heading", { level: 2 })
        .compareDocumentPosition(description),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      description.compareDocumentPosition(screen.getByText("Body sentence.")),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("renders its fields, then the band, then what sits below the band, then the notice", () => {
    renderDialog({
      band: <p>Band row.</p>,
      below: <p>Closing sentence.</p>,
      failure: {
        level: "error",
        label: "Skill has staged changes",
        message: "Nothing was restored.",
      },
    });

    const order = [
      screen.getByText("Body sentence."),
      screen.getByText("Band row."),
      screen.getByText("Closing sentence."),
      screen.getByRole("alert"),
    ];
    for (const [earlier, later] of order
      .slice(0, -1)
      .map((node, index) => [node, order[index + 1] as HTMLElement])) {
      expect(earlier?.compareDocumentPosition(later as HTMLElement)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }
  });

  it("is modal", () => {
    renderDialog();

    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
  });

  it("enters with dialog-enter: the mark holds the panel, which carries its part", () => {
    renderDialog();
    const panel = screen.getByRole("dialog");

    expect(panel).toHaveAttribute("data-dialog-panel");
    expect(
      document.querySelector('[data-motion="dialog-enter"]'),
    ).toContainElement(panel);
  });

  it("is described by nothing without a description", () => {
    renderDialog();
    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-describedby");
  });

  it("closes on a click outside when nothing runs", async () => {
    const onClose = vi.fn();
    renderDialog({ onClose });

    await clickOutside();

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("traps Tab inside the panel", async () => {
    renderDialog();

    const [cancel, confirm] = screen.getAllByRole("button");
    await userEvent.tab();
    expect(cancel).toHaveFocus();
    await userEvent.tab();
    expect(confirm).toHaveFocus();
    await userEvent.tab();
    expect(cancel).toHaveFocus();
  });

  describe("once a field has changed", () => {
    it("ignores a click outside", async () => {
      const onClose = vi.fn();
      renderDialog({ fieldsChanged: true, onClose });

      await clickOutside();

      expect(onClose).not.toHaveBeenCalled();
    });

    it("still closes on Escape", async () => {
      const onClose = vi.fn();
      renderDialog({ fieldsChanged: true, onClose });

      await userEvent.keyboard("{Escape}");

      expect(onClose).toHaveBeenCalledOnce();
    });
  });

  // A dialog that closes by sending the reader on (a successful import opens a
  // pane that takes focus) must not pull focus back to the opener (#1045).
  describe("on close", () => {
    it("returns focus to the control that opened it", async () => {
      render(<Host />);
      await userEvent.click(screen.getByRole("button", { name: "Opener" }));

      await userEvent.keyboard("{Escape}");

      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Opener" })).toHaveFocus(),
      );
    });

    it("leaves focus where the close sent it", async () => {
      render(<Host />);
      await userEvent.click(screen.getByRole("button", { name: "Opener" }));

      await userEvent.click(
        screen.getByRole("button", { name: "Import skill" }),
      );
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });

      expect(
        screen.getByRole("heading", { name: "code-review" }),
      ).toHaveFocus();
    });
  });

  it("appends the version to the title and the panel's name", () => {
    renderDialog({ title: "Remove tdd", version: "v1.2.0" });

    expect(
      screen.getByRole("dialog", { name: "Remove tdd v1.2.0" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Remove tdd v1.2.0" }),
    ).toBeInTheDocument();
    expect(screen.getByText("v1.2.0")).toHaveAttribute("translate", "no");
  });

  describe("while the action runs", () => {
    it("blocks Escape, a click outside and Cancel", async () => {
      const onClose = vi.fn();
      renderDialog({ phase: "running", onClose });

      await userEvent.keyboard("{Escape}");
      await clickOutside();
      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps Cancel focusable and describes it by the busy label", () => {
      renderDialog({ phase: "running" });

      const cancel = screen.getByRole("button", { name: "Cancel" });
      expect(cancel).not.toBeDisabled();
      expect(cancel).toHaveAttribute("aria-disabled", "true");
      expectTooltipCause(cancel, "Restoring…");
    });

    it("describes Cancel by the busy label of a body control that runs the write", async () => {
      const onClose = vi.fn();
      renderDialog({
        phase: "running-in-body",
        busyLabel: "Updating…",
        action: null,
        onClose,
        children: (
          <button type="button" aria-busy="true">
            Updating…
          </button>
        ),
      });

      const cancel = screen.getByRole("button", { name: "Cancel" });
      expect(cancel).toHaveAttribute("aria-disabled", "true");
      expectTooltipCause(cancel, "Updating…");
      await userEvent.click(cancel);
      await userEvent.keyboard("{Escape}");
      await clickOutside();

      expect(onClose).not.toHaveBeenCalled();
    });

    it("puts the spinner and the verb's busy label on the action", async () => {
      const onRun = vi.fn();
      renderDialog({ phase: "running", action: action({ onRun }) });

      const busy = screen.getByRole("button", { name: "Restoring…" });
      expect(busy).toHaveAttribute("aria-busy", "true");
      await userEvent.click(busy);

      expect(onRun).not.toHaveBeenCalled();
    });
  });

  it("closes on Escape and on Cancel when nothing runs", async () => {
    const onClose = vi.fn();
    renderDialog({ onClose });

    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["its first field", true],
    ["the panel where the form has no field", false],
  ])("going again lands focus on %s", async (_, field) => {
    render(<RoundsHost field={field} />);

    await userEvent.click(
      screen.getByRole("button", { name: "Import another prompt" }),
    );

    expect(
      field
        ? screen.getByRole("textbox", { name: "Name" })
        : screen.getByRole("dialog"),
    ).toHaveFocus();
  });

  it("stays open when the second press of a double click on going again lands on Cancel", () => {
    const onClose = vi.fn();
    render(<RoundsHost field onClose={onClose} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Import another prompt" }),
      { detail: 1 },
    );
    const cancel = screen.getByRole("button", { name: "Cancel" });
    fireEvent.click(cancel, { detail: 2 });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(cancel, { detail: 1 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  describe("the leave control", () => {
    const failure = {
      level: "error",
      label: "Skill has staged changes",
      message: "Nothing was restored.",
    } as const;

    const footer = () =>
      screen.getAllByRole("button").map((button) => button.textContent);

    it("reads Close once the dialog shows an outcome", () => {
      renderDialog({ phase: "outcome" });

      expect(footer().slice(-2)).toEqual(["Close", "Restore skill"]);
    });

    it("reads Close once a failure is shown", () => {
      renderDialog({ failure });

      expect(footer().slice(-2)).toEqual(["Close", "Restore skill"]);
    });

    it("stands alone, trailing, once an outcome leaves no action", async () => {
      const onClose = vi.fn();
      renderDialog({ phase: "outcome", action: null, onClose });

      expect(footer()).toEqual(["Close"]);
      await userEvent.click(screen.getByRole("button", { name: "Close" }));

      expect(onClose).toHaveBeenCalledOnce();
    });

    it("follows a quiet way to go again, and stays the primary", async () => {
      const onRun = vi.fn();
      renderDialog({
        phase: "outcome",
        action: null,
        again: { label: "Import another skill", onRun },
      });

      expect(footer()).toEqual(["Import another skill", "Close"]);
      expect(screen.getByRole("button", { name: "Close" })).toHaveClass(
        "bg-gray-12",
      );
      const again = screen.getByRole("button", {
        name: "Import another skill",
      });
      expect(again).not.toHaveClass("bg-gray-12");
      await userEvent.click(again);

      expect(onRun).toHaveBeenCalledOnce();
    });

    it("stands alone as the primary, trailing, once a failure without its own action leaves no action", () => {
      renderDialog({ phase: "idle", action: null, failure });

      const leave = screen.getAllByRole("button", { name: "Close" }).at(-1);
      expect(leave).toHaveClass("bg-gray-12", "ml-auto");
    });

    it("stays quiet beside a failure that carries its own action", () => {
      renderDialog({
        phase: "idle",
        action: null,
        failure: {
          ...failure,
          action: { label: "Re-read Harness", onClick: vi.fn() },
        },
      });

      const leave = screen.getAllByRole("button", { name: "Close" }).at(-1);
      expect(leave).not.toHaveClass("bg-gray-12");
    });

    it("states the failure after the body, directly above the footer", () => {
      renderDialog({ failure });

      const notice = screen.getByRole("alert");
      const body = screen.getByText("Body sentence.");
      const leave = screen.getAllByRole("button", { name: "Close" }).at(-1);
      expect(notice).toHaveTextContent("Skill has staged changes");
      expect(body.compareDocumentPosition(notice)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(notice.compareDocumentPosition(leave as HTMLElement)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    it("is described by the failure when it has no body", () => {
      render(
        <Dialog
          title="Remove tdd"
          version={null}
          announce={false}
          phase="outcome"
          action={null}
          failure={failure}
          description={null}
          fieldsChanged={false}
          band={null}
          below={null}
          onClose={vi.fn()}
        >
          {null}
        </Dialog>,
      );

      expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
        /Skill has staged changes/,
      );
    });
  });

  describe("where focus opens", () => {
    it("lands on Cancel for a destructive action", async () => {
      renderDialog({ action: action({ tone: "danger" }) });

      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(),
      );
    });

    it("lands in the first enabled field of a form", async () => {
      renderDialog({
        children: (
          <>
            <input aria-label="Locked" disabled />
            <input aria-label="Folder path" />
            <input aria-label="Name" />
          </>
        ),
      });

      await waitFor(() =>
        expect(
          screen.getByRole("textbox", { name: "Folder path" }),
        ).toHaveFocus(),
      );
    });

    it("lands on the cockpit's Select when it is the first field", async () => {
      renderDialog({
        children: (
          <>
            <span id="target-name">Target</span>
            <Select
              labelledBy="target-name"
              value="global"
              options={[{ value: "global", label: "Global" }]}
              disabled={false}
              onValueChange={vi.fn()}
            />
          </>
        ),
      });

      await waitFor(() =>
        expect(screen.getByRole("combobox", { name: "Target" })).toHaveFocus(),
      );
    });

    it("lands on the panel otherwise, so its body is read first", async () => {
      renderDialog();

      await waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());
    });
  });

  describe("an action that cannot run yet", () => {
    it("stays focusable, keeps its label and states its cause in its tooltip, drawing no line", async () => {
      const onRun = vi.fn();
      renderDialog({
        action: action({
          unavailable: "Connect a Harness to restore skills.",
          onRun,
        }),
      });

      const confirm = screen.getByRole("button", { name: "Restore skill" });
      expectTooltipCause(confirm, "Connect a Harness to restore skills.");
      expect(
        screen.queryByText("Connect a Harness to restore skills."),
      ).toBeNull();
      expect(confirm).not.toBeDisabled();
      await userEvent.click(confirm);

      expect(onRun).not.toHaveBeenCalled();
    });

    it("drops the cause once the action can run", () => {
      const { rerender } = renderDialog({
        action: action({ unavailable: "Connect a Harness to restore skills." }),
      });

      rerender(
        <Dialog
          title="Restore research"
          version={null}
          announce={false}
          phase="idle"
          action={action()}
          failure={null}
          description={null}
          fieldsChanged={false}
          band={null}
          below={null}
          onClose={vi.fn()}
        >
          <p>Body sentence.</p>
        </Dialog>,
      );

      expect(
        screen.queryByText("Connect a Harness to restore skills."),
      ).not.toBeInTheDocument();
      const confirm = screen.getByRole("button", { name: "Restore skill" });
      expect(confirm).not.toHaveAttribute("aria-description");
      expect(confirm).not.toHaveAttribute("aria-disabled");
    });

    it("is not run by Enter in a field", async () => {
      const onRun = vi.fn();
      renderDialog({
        action: action({ unavailable: "Choose a folder.", onRun }),
        children: <input aria-label="Folder path" />,
      });

      await userEvent.type(
        screen.getByRole("textbox", { name: "Folder path" }),
        "x{Enter}",
      );

      expect(onRun).not.toHaveBeenCalled();
    });
  });

  it("runs the action on Enter in a field", async () => {
    const onRun = vi.fn();
    renderDialog({
      action: action({ onRun }),
      children: <input aria-label="Folder path" />,
    });

    await userEvent.type(
      screen.getByRole("textbox", { name: "Folder path" }),
      "x{Enter}",
    );

    expect(onRun).toHaveBeenCalledOnce();
  });

  it("announces its description once the caller marks it an outcome", () => {
    renderDialog({ description: "Proposed 1 of 1 change.", announce: true });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Proposed 1 of 1 change.",
    );
  });

  it("keeps its description out of the status region otherwise", () => {
    renderDialog({ description: "Restores the folder." });

    expect(screen.queryByRole("status")).toBeNull();
  });
});
