import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";
import {
  answering,
  Notice,
  type NoticeContent,
  type NoticeProps,
  type RowTrigger,
} from "./notice";
import { machine, named, phrase } from "./phrase";

describe("Notice", () => {
  it("sets a name and a machine value apart while reading the same sentence", () => {
    render(
      <Notice
        trigger="load"
        notice={{
          level: "error",
          label: "Change already proposed",
          message: phrase`${named("tdd")} has local edits.`,
          detail: phrase`Release ${machine("v1.4.0")} replaces them.`,
          items: [phrase`${named("grill-me")} has no description.`],
        }}
      />,
    );

    const region = screen.getByRole("status");
    expect(region).toHaveTextContent(
      "tdd has local edits.grill-me has no description.Release v1.4.0 replaces them.",
    );
    expect(within(region).getByText("tdd").tagName).toBe("B");
    expect(within(region).getByText("grill-me").tagName).toBe("B");
    expect(within(region).getByText("v1.4.0")).toHaveClass("font-mono");
  });

  describe("without a message", () => {
    const emptyLines = (region: HTMLElement) =>
      [...region.querySelectorAll("span")].filter(
        (line) => line.textContent?.trim() === "",
      );

    it("shows its heading alone, without an empty line under it", () => {
      render(
        <Notice
          trigger="load"
          notice={{ level: "info", label: "Nothing to propose", message: null }}
        />,
      );

      const region = screen.getByRole("status");
      expect(region.textContent).toBe("Nothing to propose");
      expect(emptyLines(region)).toEqual([]);
    });

    it("keeps the line on what the run left alone", () => {
      render(
        <Notice
          trigger="user-action"
          notice={{
            level: "error",
            label: "Already finished",
            wholeRun: "No item landed.",
            message: null,
          }}
        />,
      );

      const region = screen.getByRole("alert");
      expect(region.textContent).toBe("✕Already finishedNo item landed.");
      expect(emptyLines(region)).toEqual([]);
    });

    it("draws no empty line in a row, where the whole-run line stays out", () => {
      render(
        <Notice
          trigger="user-action"
          variant="inline"
          notice={{
            level: "error",
            label: "Already finished",
            wholeRun: "No item landed.",
            message: null,
          }}
        />,
      );

      const region = screen.getByRole("alert");
      expect(region.textContent).toBe("✕Already finished");
      expect(emptyLines(region)).toEqual([]);
    });
  });

  it("renders no glyph for info, so nothing reads as a fault", () => {
    render(
      <Notice
        trigger="load"
        notice={{
          level: "info",
          label: "no global tools",
          message:
            "Install Claude Code or Codex and start it once to deploy skills globally.",
        }}
      />,
    );

    const region = screen.getByRole("status");
    expect(region).toHaveTextContent("no global tools");
    expect(region.textContent).not.toMatch(/[✕⚠✓]/);
  });

  it.each([
    ["success", "✓"],
    ["warning", "⚠"],
    ["error", "✕"],
  ] as const)("marks %s with its own glyph", (level, glyph) => {
    render(
      <Notice
        trigger="load"
        notice={{
          level,
          label: "a heading",
          message: "a sentence.",
          action: { label: "act", onClick: vi.fn() },
        }}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(glyph);
  });

  // The assertive region is earned, never chosen: only a level that says
  // something is wrong, and only after the user acted.
  describe("the live-region role", () => {
    const roleOf = (
      level: "info" | "success" | "warning" | "error",
      trigger: "load" | "user-action",
    ) => {
      const { unmount } = render(
        <Notice
          trigger={trigger}
          notice={{
            level,
            label: "a heading",
            message: "a sentence.",
            action: { label: "act", onClick: vi.fn() },
          }}
        />,
      );
      const role = screen
        .getByText("a heading")
        .closest("[role]")
        ?.getAttribute("role");
      unmount();
      return role;
    };

    it("is alert only for warning or error after a user action", () => {
      expect(roleOf("warning", "user-action")).toBe("alert");
      expect(roleOf("error", "user-action")).toBe("alert");
    });

    it("is status for anything that appeared on load", () => {
      expect(roleOf("warning", "load")).toBe("status");
      expect(roleOf("error", "load")).toBe("status");
    });

    it("is status for a level that states no fault", () => {
      expect(roleOf("info", "user-action")).toBe("status");
      expect(roleOf("success", "user-action")).toBe("status");
    });
  });

  // A live region that arrives together with its own content is announced
  // unreliably, and the whole role matrix rests on that announcement firing.
  it("keeps the region in the document while there is nothing to say", () => {
    const { container } = render(
      <Notice trigger="user-action" notice={null} id="notice-1" />,
    );

    const region = container.querySelector("#notice-1");
    expect(region).not.toBeNull();
    expect(region).toHaveAttribute("aria-live");
    expect(region).toBeEmptyDOMElement();
  });

  it("never moves focus to itself", () => {
    render(
      <Notice
        trigger="user-action"
        notice={{
          level: "error",
          label: "Inventory not read",
          message: "Select Re-read Skills to try again.",
        }}
      />,
    );

    expect(document.activeElement).toBe(document.body);
  });

  it("is still on screen long after a toast would have gone", () => {
    vi.useFakeTimers();
    try {
      render(
        <Notice
          trigger="user-action"
          notice={{
            level: "error",
            label: "Inventory not read",
            message: "Select Re-read Skills to try again.",
          }}
        />,
      );

      vi.advanceTimersByTime(60_000);

      expect(screen.getByRole("alert")).toHaveTextContent("Inventory not read");
    } finally {
      vi.useRealTimers();
    }
  });

  it("wires a form field's aria-describedby through id", () => {
    render(
      <Notice
        id="path-error"
        trigger="user-action"
        notice={{
          level: "error",
          label: "not a folder",
          message: "That path is a file.",
        }}
      />,
    );

    expect(screen.getByRole("alert")).toHaveAttribute("id", "path-error");
  });

  describe("the action", () => {
    it("fires what the caller passed", async () => {
      const onClick = vi.fn();
      render(
        <Notice
          trigger="user-action"
          notice={{
            level: "error",
            label: "the removal failed",
            message: "apm didn't confirm the removal.",
            action: { label: "retry", onClick },
          }}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: "retry" }));

      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("stays inert and focusable under its busy label while its write runs", async () => {
      const onClick = vi.fn();
      render(
        <Notice
          trigger="user-action"
          notice={{
            level: "error",
            label: "the removal failed",
            message: "apm didn't confirm the removal.",
            action: { label: "retry", onClick, busy: "remove" },
          }}
        />,
      );

      const button = screen.getByRole("button", { name: "Removing…" });
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).toHaveAttribute("aria-busy", "true");
      expect(button).not.toBeDisabled();
      await userEvent.click(button);
      expect(onClick).not.toHaveBeenCalled();
    });

    it("renders no control when the level offers none", () => {
      render(
        <Notice
          trigger="user-action"
          notice={{
            level: "error",
            label: "can't be removed",
            message: "That repo isn't registered with Maestro.",
          }}
        />,
      );

      expect(screen.queryByRole("button")).toBeNull();
    });
  });

  describe("the inline variant", () => {
    const regionOf = (variant: "block" | "inline") => {
      const { unmount } = render(
        <Notice
          variant={variant}
          trigger="load"
          notice={{
            level: "error",
            label: "a heading",
            message: "a sentence.",
          }}
        />,
      );
      const className = screen.getByRole("status").className;
      unmount();
      return className;
    };

    it("drops the panel's fill, outline and corner", () => {
      const inline = regionOf("inline");
      expect(inline).not.toMatch(/\bbg-/);
      expect(inline).not.toMatch(/\brounded-control\b/);
      expect(inline).not.toMatch(/(^|\s)border(\s|$)/);
    });

    it("keeps a 1px rule so the notice still reads as its own aside", () => {
      expect(regionOf("inline")).toMatch(/\bborder-l\b/);
    });

    it("keeps the bar's text hierarchy, the step darker than its cause", () => {
      render(
        <Notice
          variant="inline"
          trigger="silent"
          notice={{
            level: "error",
            label: "a heading",
            message: "the step.",
            detail: "the cause.",
          }}
        />,
      );

      expect(screen.getByText("the step.")).toHaveClass("text-gray-12");
      expect(screen.getByText("the cause.")).toHaveClass("text-gray-11");
    });

    it("is the panel by default, for every notice outside a row", () => {
      const block = regionOf("block");
      expect(block).toMatch(/\bbg-/);
      expect(block).toMatch(/\brounded-control\b/);
    });
  });

  it.each(["info", "success", "warning", "error"] as const)(
    "renders the detail of a %s notice below its sentence",
    (level) => {
      render(
        <Notice
          trigger="load"
          notice={{
            level,
            label: "a heading",
            message: "a sentence.",
            detail: "The cause, in one sentence.",
            action: { label: "act", onClick: vi.fn() },
          }}
        />,
      );

      const detail = screen.getByText("The cause, in one sentence.");
      expect(screen.getByRole("status")).toContainElement(detail);
      expect(detail.previousElementSibling).toHaveTextContent("a sentence.");
    },
  );

  describe("the close control", () => {
    const outcome = {
      level: "success",
      label: "Release published",
      message: "Maestro tagged v1.3.0 and re-read Inventory.",
    } as const;

    it("is absent when nothing handles a dismissal", () => {
      render(<Notice trigger="user-action" notice={outcome} />);

      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("is named after the notice and hands the press to its handler", async () => {
      const onDismiss = vi.fn();
      render(
        <Notice trigger="user-action" notice={outcome} onDismiss={onDismiss} />,
      );

      await userEvent.click(
        screen.getByRole("button", { name: "Close Release published" }),
      );

      expect(onDismiss).toHaveBeenCalled();
    });

    it("compiles only on an outcome notice in the panel", () => {
      // @ts-expect-error a notice raised on load states a current condition
      <Notice trigger="load" notice={outcome} onDismiss={vi.fn()} />;
      // @ts-expect-error a notice inside a row has no room for a control
      <Notice
        trigger="user-action"
        variant="inline"
        notice={outcome}
        onDismiss={vi.fn()}
      />;
    });
  });

  describe("the whole-run sentence", () => {
    const refusal = {
      level: "error",
      label: "Linked skill folder",
      message: "Delete the link, then deploy again.",
      wholeRun: "No item landed.",
    } as const;

    it("stands in front of the message in a bar", () => {
      render(<Notice trigger="user-action" notice={refusal} />);

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Linked skill folderNo item landed. Delete the link, then deploy again.",
      );
    });

    it("stays out of the inline form", () => {
      render(
        <Notice trigger="user-action" variant="inline" notice={refusal} />,
      );

      expect(screen.getByRole("alert")).toHaveTextContent(
        /^✕Linked skill folderDelete the link, then deploy again\.$/,
      );
    });
  });

  it("is silent only in the inline form, never as a bar", () => {
    type Silent = { trigger: RowTrigger; notice: NoticeContent };
    expectTypeOf<Silent & { variant: "inline" }>().toExtend<NoticeProps>();
    expectTypeOf<Silent>().not.toExtend<NoticeProps>();
    expectTypeOf<Silent & { variant: "block" }>().not.toExtend<NoticeProps>();
  });

  it("announces nothing in its silent form", () => {
    render(
      <Notice
        trigger="silent"
        variant="inline"
        notice={{
          level: "error",
          label: "a heading",
          message: "a sentence.",
        }}
      />,
    );

    expect(screen.getByText("a sentence.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(document.querySelector("[aria-live]")).toBeNull();
  });

  it("states a warning that carries no action", () => {
    render(
      <Notice
        trigger="load"
        notice={{
          level: "warning",
          label: "Skill checks found issues",
          message: "You can still import the skill.",
        }}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("⚠");
    expect(screen.queryByRole("button")).toBeNull();
  });

  describe("the items", () => {
    it("lists each item, in order, under the message", () => {
      render(
        <Notice
          trigger="load"
          notice={{
            level: "warning",
            label: "Skill checks found issues",
            message: "You can still publish the release.",
            items: [
              "broken has no SKILL.md.",
              "blank has an empty description.",
            ],
          }}
        />,
      );

      const list = screen.getByRole("list");
      expect(
        screen
          .getByText("You can still publish the release.")
          .compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        within(list)
          .getAllByRole("listitem")
          .map((item) => item.textContent),
      ).toEqual(["broken has no SKILL.md.", "blank has an empty description."]);
    });

    it("draws no list without items", () => {
      render(
        <Notice
          trigger="load"
          notice={{
            level: "warning",
            label: "a heading",
            message: "a sentence.",
          }}
        />,
      );

      expect(screen.queryByRole("list")).toBeNull();
    });
  });

  it("sets a primary action as the pane's primary button", () => {
    render(
      <Notice
        trigger="load"
        notice={{
          level: "warning",
          label: "Deploy incomplete",
          message: "Some deployed skills are missing from the target.",
          action: { label: "Retry deploy", onClick: vi.fn(), primary: true },
        }}
      />,
    );

    expect(screen.getByRole("button", { name: "Retry deploy" })).toHaveClass(
      "bg-gray-12",
    );
  });

  describe("notice-in", () => {
    const refusal: NoticeContent = {
      level: "error",
      label: "The write failed",
      message: "a sentence.",
    };
    const block = (role: "alert" | "status") => screen.getByRole(role);

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it.each(["warning", "error"] as const)(
      "marks a %s that answers the operator's action, for 150 ms",
      (level) => {
        render(<Notice trigger="user-action" notice={{ ...refusal, level }} />);

        expect(block("alert")).toHaveAttribute("data-motion", "notice-in");
        act(() => vi.advanceTimersByTime(149));
        expect(block("alert")).toHaveAttribute("data-motion", "notice-in");
        act(() => vi.advanceTimersByTime(1));
        expect(block("alert")).not.toHaveAttribute("data-motion");
      },
    );

    it("leaves a load notice, an info notice and a success notice still", () => {
      const { rerender } = render(<Notice trigger="load" notice={refusal} />);
      expect(block("status")).not.toHaveAttribute("data-motion");

      for (const level of ["info", "success"] as const) {
        rerender(<Notice trigger="user-action" notice={null} />);
        rerender(
          <Notice trigger="user-action" notice={{ ...refusal, level }} />,
        );
        expect(block("status")).not.toHaveAttribute("data-motion");
      }
    });

    it("runs again for a refusal after the last one left, or in its place", () => {
      const { rerender } = render(
        <Notice trigger="user-action" notice={refusal} />,
      );
      act(() => vi.advanceTimersByTime(150));

      rerender(<Notice trigger="user-action" notice={null} />);
      rerender(<Notice trigger="user-action" notice={refusal} />);
      expect(block("alert")).toHaveAttribute("data-motion", "notice-in");
      act(() => vi.advanceTimersByTime(150));

      rerender(
        <Notice
          trigger="user-action"
          notice={{ ...refusal, label: "Another refusal" }}
        />,
      );
      expect(block("alert")).toHaveAttribute("data-motion", "notice-in");
    });

    it("moves in once: a notice that stands stays still through a new render", () => {
      const { rerender } = render(
        <Notice trigger="user-action" notice={refusal} />,
      );
      act(() => vi.advanceTimersByTime(150));

      rerender(<Notice trigger="user-action" notice={{ ...refusal }} />);
      expect(block("alert")).not.toHaveAttribute("data-motion");
    });

    it("leaves at once", () => {
      const { container, rerender } = render(
        <Notice trigger="user-action" notice={refusal} />,
      );

      rerender(<Notice trigger="user-action" notice={null} />);
      expect(container).toHaveTextContent("");
      expect(container.querySelector("[data-motion]")).toBeNull();
    });

    it("moves a failed read the operator pressed for, and announces it politely", () => {
      render(<Notice trigger="reread" notice={refusal} />);

      expect(block("status")).toHaveAttribute("data-motion", "notice-in");
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("moves one answer in once, also when it mounts again, and still announces it", () => {
      const answered = answering(refusal, new Error("refused"));
      const { unmount } = render(
        <Notice trigger="user-action" notice={answered} />,
      );
      expect(block("alert")).toHaveAttribute("data-motion", "notice-in");
      unmount();

      const again = render(
        <Notice trigger="user-action" notice={{ ...answered }} />,
      );
      expect(block("alert")).not.toHaveAttribute("data-motion");
      again.unmount();

      render(
        <Notice
          trigger="user-action"
          notice={answering(refusal, new Error("refused"))}
        />,
      );
      expect(block("alert")).toHaveAttribute("data-motion", "notice-in");
    });

    it("moves a row's silent problem only where it answers a press, and announces neither", () => {
      const { rerender } = render(
        <Notice trigger="silent" variant="inline" notice={refusal} />,
      );
      const marked = () => document.querySelector("[data-motion=notice-in]");
      expect(marked()).toBeNull();

      rerender(
        <Notice
          key="answer"
          trigger="silent-answer"
          variant="inline"
          notice={refusal}
        />,
      );
      expect(marked()).toHaveTextContent("The write failed");
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByRole("status")).toBeNull();
    });

    it("stays still when a press comes while a load notice stands", () => {
      const { rerender } = render(<Notice trigger="load" notice={refusal} />);

      rerender(<Notice trigger="reread" notice={refusal} />);
      expect(block("status")).not.toHaveAttribute("data-motion");
    });
  });
});
