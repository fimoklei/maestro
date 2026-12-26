import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Notice } from "./notice";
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

  it.each([
    ["block", "Nothing was deployed. Run rm x and then deploy again."],
    ["inline", "Run rm x and then deploy again."],
  ] as const)(
    "states the whole run only where it stands for one (%s)",
    (variant, read) => {
      render(
        <Notice
          trigger="load"
          variant={variant}
          notice={{
            level: "error",
            label: "Linked skill folder",
            wholeRun: "Nothing was deployed.",
            message: phrase`Run ${machine("rm x")} and then deploy again.`,
          }}
        />,
      );

      expect(screen.getByRole("status").textContent).toBe(
        `✕Linked skill folder${read}`,
      );
    },
  );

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
});
