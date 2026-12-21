import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentProps, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fakeTimeouts,
  hoverOpen,
  measureAs,
  passTime,
  shownTooltip,
} from "../test-utils";
import { DetailPane, DetailPaneSlot, type PaneNotice } from "./detail-pane";
import { named, phrase } from "./phrase";

type Props = ComponentProps<typeof DetailPane>;

function renderPane(props: Partial<Props> = {}) {
  return render(
    <DetailPane
      title="tdd"
      activeKey="tdd"
      onClose={() => {}}
      getTriggerElement={() => null}
      facts={[{ label: "Type", value: "Skill" }]}
      paragraph={["Test-driven development."]}
      subList={<input aria-label="Note" />}
      foot={[{ label: "Deploy skill", onSelect: () => {} }]}
      {...props}
    />,
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const PRIMARY = "bg-gray-12";
const follows = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const RETRY: PaneNotice = {
  content: {
    level: "warning",
    label: "Deploy incomplete",
    message: "The deploy stopped part way.",
    action: { label: "Retry deploy", onClick: () => {} },
  },
  trigger: "load",
  retry: true,
};

const pane = () => screen.getByRole("complementary", { name: "tdd detail" });
const heading = () => screen.getByRole("heading", { level: 2, name: "tdd" });

describe("DetailPane", () => {
  it("is a landmark named for its subject, headed by that subject", () => {
    renderPane();

    expect(pane()).toContainElement(heading());
    expect(pane()).toHaveTextContent("Test-driven development.");
  });

  it("puts its actions at the foot, after everything it reads out", () => {
    renderPane();

    const body = screen.getByText("Test-driven development.");
    const action = screen.getByRole("button", { name: "Actions for tdd" });
    expect(
      body.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps its actions outside the region that scrolls", () => {
    renderPane();

    const scroller = screen
      .getByText("Test-driven development.")
      .closest(".overflow-y-auto");
    expect(scroller).not.toBeNull();
    expect(scroller).not.toContainElement(
      screen.getByRole("button", { name: "Actions for tdd" }),
    );
  });

  it("closes from its close control", async () => {
    const onClose = vi.fn();
    renderPane({ onClose });

    await userEvent.click(
      screen.getByRole("button", { name: "Close tdd detail" }),
    );

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes on Escape", async () => {
    // Not a modal, but a keyboard user still needs a way back.
    const onClose = vi.fn();
    renderPane({ onClose });

    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("moves focus to its heading when it opens, behind a visible ring", () => {
    renderPane();

    expect(heading()).toHaveFocus();
    expect(heading()).toHaveClass("focus-visible:outline-2");
  });

  it("moves focus to the control its opener names instead", () => {
    renderPane({ initialFocus: "input" });

    expect(screen.getByRole("textbox", { name: "Note" })).toHaveFocus();
  });

  it("leaves focus alone when its opener placed it elsewhere", () => {
    const elsewhere = document.createElement("button");
    document.body.appendChild(elsewhere);
    elsewhere.focus();

    renderPane({ initialFocus: null });

    expect(elsewhere).toHaveFocus();
    elsewhere.remove();
  });

  it("returns focus to the element that opened it once it closes", () => {
    // A lookup resolved at close time: the row behind it can remount.
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);

    const { unmount } = renderPane({ getTriggerElement: () => trigger });
    unmount();

    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it("states where its subject sits in the list", () => {
    renderPane({ position: { index: 6, count: 36 }, onPage: () => {} });

    expect(pane()).toHaveTextContent("7 / 36");
    expect(screen.getByText("7 of 36")).toBeInTheDocument();
  });

  it("pages to the next and previous row with the arrow keys", async () => {
    const onPage = vi.fn();
    renderPane({ position: { index: 6, count: 36 }, onPage });

    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard("{ArrowUp}");

    expect(onPage.mock.calls).toEqual([[1], [-1]]);
  });

  it("stops at either end of the list", async () => {
    const onPage = vi.fn();
    const { unmount } = renderPane({
      position: { index: 0, count: 2 },
      onPage,
    });
    await userEvent.keyboard("{ArrowUp}");
    unmount();

    renderPane({ position: { index: 1, count: 2 }, onPage });
    await userEvent.keyboard("{ArrowDown}");

    expect(onPage).not.toHaveBeenCalled();
  });

  it("leaves the arrow keys to a field inside it", async () => {
    const onPage = vi.fn();
    renderPane({ position: { index: 6, count: 36 }, onPage });

    await userEvent.click(screen.getByRole("textbox", { name: "Note" }));
    await userEvent.keyboard("{ArrowDown}");

    expect(onPage).not.toHaveBeenCalled();
  });

  it("shows no position for a subject the list no longer holds", () => {
    renderPane({ position: null, onPage: () => {} });

    expect(pane()).not.toHaveTextContent("/");
  });
});

// A screen around the pane: the row that opened it, a control and plain text
// beside it, and a grid whose rows move the pane.
function Screen({ onClose = () => {} }: { onClose?: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button">tdd row</button>
      <button type="button">Filter</button>
      <p>Plain text</p>
      {/* biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: WAI-ARIA's grid pattern builds on a table */}
      <table role="grid" aria-label="Skills">
        <thead>
          <tr>
            <th>Name</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>debugging</td>
          </tr>
        </tbody>
      </table>
      {open ? (
        <DetailPane
          title="tdd"
          activeKey="tdd"
          onClose={() => {
            onClose();
            setOpen(false);
          }}
          getTriggerElement={() =>
            screen.queryByRole("button", { name: "tdd row" })
          }
          paragraph={["Test-driven development."]}
        />
      ) : null}
    </>
  );
}

describe("DetailPane heading", () => {
  const NAME = "keep-release-notes-in-step-with-every-deployed-skill";
  const tooltip = () => screen.queryByRole("tooltip", { hidden: true });
  const open = () => renderPane({ title: NAME });
  const name = () => screen.getByText(NAME);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("gives a shortened name in full on hover", async () => {
    measureAs(300, 100);
    open();

    await hoverOpen(name());

    expect(await shownTooltip()).toHaveTextContent(NAME);
  });

  it("gives a shortened name in full on Tab focus, not as the pane opens", async () => {
    measureAs(300, 100);
    fakeTimeouts();
    open();
    passTime(500);
    expect(screen.getByRole("heading", { level: 2, name: NAME })).toHaveFocus();
    expect(tooltip()).toBeNull();

    const text = name();
    await userEvent.tab();

    expect(text).toHaveFocus();
    expect(await shownTooltip()).toHaveTextContent(NAME);
  });

  it("adds no tooltip and no Tab stop to a name that fits", async () => {
    measureAs(100, 100);
    fakeTimeouts();
    open();

    await userEvent.hover(name());
    passTime(500);
    expect(tooltip()).toBeNull();

    await userEvent.tab();

    expect(
      screen.getByRole("button", { name: `Close ${NAME} detail` }),
    ).toHaveFocus();
  });
});

describe("DetailPane slots", () => {
  it("renders facts, paragraph, notice and sub-list in that order", () => {
    renderPane({ notices: [RETRY] });

    const order = [
      screen.getByText("Type"),
      screen.getByText("Test-driven development."),
      screen.getByText("Deploy incomplete"),
      screen.getByRole("textbox", { name: "Note" }),
    ];
    for (const [index, node] of order.slice(1).entries()) {
      expect(follows(order[index] as Element, node)).toBe(true);
    }
  });

  it("sets every paragraph line in one style", () => {
    renderPane({ paragraph: ["First line.", "Review requested from ana"] });

    for (const line of ["First line.", "Review requested from ana"]) {
      expect(screen.getByText(line).parentElement).toHaveClass(
        "text-gray-12",
        "text-prose",
      );
    }
  });

  it("sets a name in the paragraph apart, in full and clamped", () => {
    const line = phrase`Holds skills deployed from ${named("fimoklei/harness")}.`;
    for (const clampParagraph of [false, true]) {
      const { unmount } = renderPane({ paragraph: [line], clampParagraph });

      const name = screen.getByText("fimoklei/harness");
      expect(name.tagName).toBe("B");
      expect(name.parentElement).toHaveTextContent(
        "Holds skills deployed from fimoklei/harness.",
      );
      unmount();
    }
  });
});

describe("DetailPane clamped line", () => {
  // happy-dom lays nothing out, so the line overflows only where stubbed.
  const overflow = (px: number) =>
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(px);
  beforeEach(() => overflow(60));
  afterEach(() => vi.restoreAllMocks());

  it("clamps only the last paragraph line, the lines above it whole and apart", () => {
    renderPane({
      paragraph: ["1 of 2 targets has local edits.", "A long description."],
      clampParagraph: true,
    });

    const toggled = document.getElementById(
      screen
        .getByRole("button", { name: "More" })
        .getAttribute("aria-controls") ?? "",
    );
    expect(toggled).toHaveTextContent("A long description.");
    expect(toggled).not.toHaveTextContent("1 of 2 targets has local edits.");
  });

  it("shows the next subject's long line clamped again", async () => {
    const props = {
      paragraph: ["1 of 2 targets has local edits.", "A long description."],
      clampParagraph: true,
    };
    const { rerender } = renderPane(props);
    await userEvent.click(screen.getByRole("button", { name: "More" }));

    rerender(
      <DetailPane
        title="jobs"
        activeKey="jobs"
        onClose={() => {}}
        getTriggerElement={() => null}
        {...props}
      />,
    );

    expect(screen.getByRole("button", { name: "More" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("opens the clamped line from a More button and closes it from Less", async () => {
    renderPane({
      paragraph: ["1 of 2 targets has local edits.", "A long description."],
      clampParagraph: true,
    });
    const line = screen.getByText("A long description.");
    const more = screen.getByRole("button", { name: "More" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    // `block` would undo the clamp's own display.
    expect(line).toHaveClass("line-clamp-3");
    expect(line).not.toHaveClass("block");

    await userEvent.click(more);

    const less = screen.getByRole("button", { name: "Less" });
    expect(less).toHaveAttribute("aria-expanded", "true");
    expect(line).not.toHaveClass("line-clamp-3");

    await userEvent.click(less);

    expect(screen.getByRole("button", { name: "More" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(line).toHaveClass("line-clamp-3");
  });

  it("offers no More where the line fits in three lines", () => {
    overflow(0);
    renderPane({ paragraph: ["A short description."], clampParagraph: true });

    expect(screen.getByText("A short description.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  });
});

describe("DetailPane primary", () => {
  const UPDATE = { label: "Update target", step: "update" as const };
  const NOT_BEHIND = [
    { label: "Import local edits", step: "import" as const },
    { label: "Deploy skill" },
  ];
  const steps = { foot: [...NOT_BEHIND, UPDATE] };

  it("makes a notice's retry the one primary", () => {
    renderPane({ ...steps, notices: [RETRY] });

    expect(button("Retry deploy")).toHaveClass(PRIMARY);
    expect(screen.queryByRole("button", { name: "Update target" })).toBeNull();
    // #1744: without a primary in the foot, its items sit behind the ⋯.
    expect(button("Actions for tdd")).not.toHaveClass(PRIMARY);
    expect(
      screen.queryByRole("button", { name: "Import local edits" }),
    ).toBeNull();
  });

  it("makes Import local edits primary over Update target, which would discard the edits", () => {
    renderPane(steps);

    expect(button("Import local edits")).toHaveClass(PRIMARY);
    expect(screen.queryByRole("button", { name: "Update target" })).toBeNull();
  });

  it("makes Update target primary where nothing reads Local edits", () => {
    renderPane({ foot: [{ label: "Deploy skill" }, UPDATE] });

    expect(button("Update target")).toHaveClass(PRIMARY);
  });

  it("makes Import local edits primary where nothing is behind", () => {
    renderPane({ foot: NOT_BEHIND });

    expect(button("Import local edits")).toHaveClass(PRIMARY);
    expect(screen.queryByRole("button", { name: "Deploy skill" })).toBeNull();
  });

  it("makes nothing primary where the state names no next step", () => {
    renderPane();

    expect(screen.queryByRole("button", { name: "Deploy skill" })).toBeNull();
    expect(button("Actions for tdd")).not.toHaveClass(PRIMARY);
  });

  it("makes the first enabled item primary where the ⋮ order leads with the next step", () => {
    renderPane({
      leadsWithNextStep: true,
      foot: [
        { label: "Propose change", disabled: true },
        { label: "Remove skill", danger: true },
        { label: "Deploy skill" },
      ],
    });

    expect(button("Deploy skill")).toHaveClass(PRIMARY);
    expect(screen.queryByRole("button", { name: "Propose change" })).toBeNull();
  });
});

describe("DetailPane outside press", () => {
  it("closes on a press outside it", async () => {
    const onClose = vi.fn();
    render(<Screen onClose={onClose} />);

    await userEvent.click(screen.getByText("Plain text"));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays open on a press inside it", async () => {
    const onClose = vi.fn();
    render(<Screen onClose={onClose} />);

    await userEvent.click(screen.getByText("Test-driven development."));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays open on a press on a table row, which moves the pane instead", async () => {
    const onClose = vi.fn();
    render(<Screen onClose={onClose} />);

    await userEvent.click(screen.getByText("debugging"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on a press on a table's header, which moves nothing", async () => {
    const onClose = vi.fn();
    render(<Screen onClose={onClose} />);

    await userEvent.click(screen.getByText("Name"));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("leaves a press to an open menu or dialog, which closes alone", async () => {
    // Radix portals both outside the pane, so a press inside one is outside it.
    const onClose = vi.fn();
    render(
      <>
        <Screen onClose={onClose} />
        <div role="menu">
          <button type="button" role="menuitem">
            Remove from target
          </button>
        </div>
      </>,
    );

    await userEvent.click(screen.getByRole("menuitem"));
    await userEvent.click(screen.getByText("Plain text"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("ignores a control outside it activated from the keyboard", async () => {
    const onClose = vi.fn();
    render(<Screen onClose={onClose} />);

    screen.getByRole("button", { name: "Filter" }).focus();
    await userEvent.keyboard("{Enter}");

    expect(onClose).not.toHaveBeenCalled();
  });

  it("leaves focus on the control the press landed on", async () => {
    render(<Screen />);

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));

    expect(
      screen.queryByRole("complementary", { name: "tdd detail" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filter" })).toHaveFocus();
  });

  it("returns focus to its row after a press on nothing focusable", async () => {
    render(<Screen />);

    await userEvent.click(screen.getByText("Plain text"));

    expect(
      screen.queryByRole("complementary", { name: "tdd detail" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "tdd row" })).toHaveFocus();
  });

  it("returns focus to its row on Escape, even from a control outside it", async () => {
    render(<Screen />);

    screen.getByRole("button", { name: "Filter" }).focus();
    await userEvent.keyboard("{Escape}");

    expect(
      screen.queryByRole("complementary", { name: "tdd detail" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "tdd row" })).toHaveFocus();
  });
});

function Slot({ open }: { open: boolean }) {
  return (
    <>
      <button type="button">tdd row</button>
      <DetailPaneSlot open={open}>
        {open ? (
          <DetailPane
            title="tdd"
            activeKey="tdd"
            onClose={() => {}}
            getTriggerElement={() =>
              screen.queryByRole("button", { name: "tdd row" })
            }
            paragraph={["Test-driven development."]}
          />
        ) : null}
      </DetailPaneSlot>
    </>
  );
}

const slotOf = (text: string) =>
  screen.queryByText(text)?.closest("[data-motion]");

describe("DetailPaneSlot motion", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("carries pane-enter while the pane is open", () => {
    render(<Slot open />);

    expect(slotOf("Test-driven development.")).toHaveAttribute(
      "data-motion",
      "pane-enter",
    );
    expect(slotOf("Test-driven development.")).toHaveAttribute(
      "data-state",
      "open",
    );
  });

  it("keeps the closing pane for its exit, then unmounts it", () => {
    const { rerender } = render(<Slot open />);

    rerender(<Slot open={false} />);

    expect(slotOf("Test-driven development.")).toHaveAttribute(
      "data-state",
      "closed",
    );
    expect(
      screen.queryByRole("complementary", { name: "tdd detail" }),
    ).toBeNull();

    act(() => vi.runAllTimers());

    expect(screen.queryByText("Test-driven development.")).toBeNull();
  });

  it("returns focus to its row as it starts to close, not once it unmounts", () => {
    const { rerender } = render(<Slot open />);
    expect(heading()).toHaveFocus();

    rerender(<Slot open={false} />);

    expect(screen.getByRole("button", { name: "tdd row" })).toHaveFocus();
  });

  it("unmounts at once under reduced motion", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          matches: query === "(prefers-reduced-motion: reduce)",
          media: query,
        }) as MediaQueryList,
    );
    const { rerender } = render(<Slot open />);

    rerender(<Slot open={false} />);

    expect(screen.queryByText("Test-driven development.")).toBeNull();
  });
});
