import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { GroupedList, type GroupedListGroup } from "./grouped-list";
import type { Problem } from "./notice";

const COPIES_DIFFER = {
  tone: "failed" as const,
  label: "Copies differ",
  message: "Make the copies the same.",
};

const GROUPS: GroupedListGroup[] = [
  {
    tone: "neutral",
    legend: "Can be imported · 2",
    rows: [
      { key: "tdd", name: "tdd" },
      { key: "jobs", name: "jobs" },
    ],
  },
  {
    tone: "attention",
    legend: "Undoes newer Harness changes · 1",
    rows: [{ key: "grill", name: "grill", sentence: "Deployed from v0.3.1." }],
  },
  {
    tone: "failed",
    legend: "Can't be imported · 1",
    rows: [{ key: "brief", name: "brief", problem: COPIES_DIFFER }],
  },
];

function checklist({
  checked = new Set(["tdd"]),
  isRunning = false,
  groups = GROUPS,
} = {}) {
  const onToggle = vi.fn();
  render(
    <GroupedList
      groups={groups}
      checklist={{ checked, onToggle, isRunning, firstBox: null }}
      live={null}
    />,
  );
  return { onToggle };
}

describe("GroupedList as a checklist", () => {
  it("names each group by its legend and each box by its row", () => {
    checklist();

    const group = screen.getByRole("group", { name: "Can be imported · 2" });
    expect(within(group).getAllByRole("checkbox")).toHaveLength(2);
    expect(within(group).getByRole("checkbox", { name: "tdd" })).toBeChecked();
    expect(
      within(group).getByRole("checkbox", { name: "jobs" }),
    ).not.toBeChecked();
  });

  it("draws a group without boxes as the read-only list does", () => {
    checklist({
      groups: [
        { ...(GROUPS[0] as GroupedListGroup), boxes: "none" },
        GROUPS[1] as GroupedListGroup,
      ],
    });

    const plain = screen.getByRole("group", { name: "Can be imported · 2" });
    expect(within(plain).getByText("tdd")).toBeVisible();
    expect(within(plain).queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("checkbox", { name: "grill" })).toBeVisible();
  });

  it("toggles a row by its key", async () => {
    const { onToggle } = checklist();

    await userEvent.click(screen.getByRole("checkbox", { name: "jobs" }));

    expect(onToggle).toHaveBeenCalledWith("jobs");
  });

  it("keeps a refused row's box focusable and unavailable, its reason heard", async () => {
    const { onToggle } = checklist({ checked: new Set(["brief"]) });

    const box = screen.getByRole("checkbox", { name: "brief" });
    expect(box).not.toBeDisabled();
    expect(box).toHaveAttribute("aria-disabled", "true");
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(
      "Copies differ Make the copies the same.",
    );

    box.focus();
    expect(box).toHaveFocus();
    await userEvent.click(box);
    await userEvent.keyboard(" ");
    expect(box).not.toBeChecked();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("states a refused row's problem under its name and describes the box with it", async () => {
    const { onToggle } = checklist({
      groups: [
        {
          tone: "failed",
          legend: "Can't be imported · 1",
          rows: [
            {
              key: "brief",
              name: "brief",
              problem: {
                tone: "failed",
                label: "Copies differ",
                message: "Make the copies the same.",
                detail: "Claude Code and Codex contain different versions.",
              },
            },
          ],
        },
      ],
    });

    expect(screen.getByRole("listitem")).toHaveTextContent(
      /^brief✕Copies differMake the copies the same\.Claude Code and Codex contain different versions\.$/,
    );
    const box = screen.getByRole("checkbox", { name: "brief" });
    expect(box).toHaveAccessibleDescription(
      "Copies differ Make the copies the same. Claude Code and Codex contain different versions.",
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(document.querySelector("[data-motion]")).toBeNull();

    box.focus();
    expect(box).toHaveFocus();
    await userEvent.click(box);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("states a refused category under a row that can still run, after its cost", async () => {
    const { onToggle } = checklist({
      groups: [
        {
          tone: "attention",
          legend: "Already in the Harness · 1",
          rows: [
            {
              key: "review",
              name: "review",
              sentence: "Replaces the one in the Harness",
              control: (describedBy) => (
                <button type="button" aria-describedby={describedBy}>
                  Set category for review
                </button>
              ),
              problem: {
                tone: "failed",
                label: "Category not added",
                message: "Add it again.",
              },
            },
          ],
        },
      ],
    });

    expect(screen.getByRole("listitem")).toHaveTextContent(
      /^reviewReplaces the one in the HarnessSet category for review✕Category not addedAdd it again\.$/,
    );
    const box = screen.getByRole("checkbox", { name: "review" });
    expect(box).toHaveAccessibleDescription(
      "Replaces the one in the Harness Category not added Add it again.",
    );
    expect(
      screen.getByRole("button", { name: "Set category for review" }),
    ).toHaveAccessibleDescription("Category not added Add it again.");
    expect(
      document.querySelector('[data-motion="notice-in"]'),
    ).toHaveTextContent("Category not added");
    await userEvent.click(box);
    expect(onToggle).toHaveBeenCalledWith("review");
  });

  it("links a costly row's sentence to its box", () => {
    checklist();

    expect(
      screen.getByRole("checkbox", { name: "grill" }),
    ).toHaveAccessibleDescription("Deployed from v0.3.1.");
  });

  it("holds every box while the action runs", () => {
    checklist({ isRunning: true });

    expect(screen.getByRole("checkbox", { name: "tdd" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "grill" })).toBeDisabled();
  });

  it("draws nothing for an empty group", () => {
    checklist({
      groups: [
        GROUPS[0] as GroupedListGroup,
        { ...(GROUPS[1] as GroupedListGroup), rows: [] },
      ],
    });

    expect(screen.getAllByRole("group")).toHaveLength(1);
  });

  it("ends a row in its own control, after its sentence", () => {
    checklist({
      groups: [
        {
          tone: "attention",
          legend: "Already in the Harness · 1",
          rows: [
            {
              key: "review",
              name: "review",
              sentence: "Replaces the one in the Harness",
              control: () => (
                <button type="button">Set category for review</button>
              ),
            },
          ],
        },
      ],
    });

    const row = screen.getByRole("listitem");
    const control = within(row).getByRole("button", {
      name: "Set category for review",
    });
    expect(row).toHaveTextContent(
      /^reviewReplaces the one in the HarnessSet category for review$/,
    );
    expect(control).toBeInTheDocument();
  });

  it("states a long cost whole, beside the row's name", () => {
    const reason =
      "The skill folder ~/Projects/acme/.claude/skills/review-pull-request-before-merge holds no SKILL.md. Add one, then select Import skills again.";
    checklist({
      groups: [
        {
          tone: "attention",
          legend: "Already in the Harness · 1",
          rows: [{ key: "review", name: "review", sentence: reason }],
        },
      ],
    });

    const box = screen.getByRole("checkbox", { name: "review" });
    expect(box).toHaveAccessibleDescription(reason);
    expect(screen.getByText(reason).parentElement?.contains(box)).toBe(true);
  });

  it("wraps a long name beside its sentence, cutting off no part of it", () => {
    const name = "Discard local edits for tdd in ~/.claude/skills";
    checklist({
      groups: [
        {
          tone: "attention",
          legend: null,
          rows: [
            {
              key: "tdd",
              name,
              sentence: "tdd has local edits. This update replaces them.",
            },
          ],
        },
      ],
    });

    expect(screen.getByText(name)).not.toHaveClass("truncate");
  });

  it("keeps a row's choice under its line", () => {
    checklist({
      groups: [
        {
          tone: "attention",
          legend: "Copies differ · 1",
          rows: [
            {
              key: "brief",
              name: "brief",
              sentence: "The copies differ.",
              choice: <input type="radio" aria-label="Claude Code" />,
            },
          ],
        },
      ],
    });

    const row = screen.getByRole("listitem");
    const radio = within(row).getByRole("radio", { name: "Claude Code" });
    const line = within(row).getByText("The copies differ.").parentElement;
    expect(line?.contains(radio)).toBe(false);
    expect(line?.contains(screen.getByRole("checkbox"))).toBe(true);
  });

  it("hands the first box of the first group with rows to the focus target", () => {
    const firstBox = { current: null as HTMLInputElement | null };
    render(
      <GroupedList
        groups={[
          { ...(GROUPS[0] as GroupedListGroup), rows: [] },
          ...GROUPS.slice(1),
        ]}
        checklist={{
          checked: new Set(),
          onToggle: vi.fn(),
          isRunning: false,
          firstBox,
        }}
        live={null}
      />,
    );

    expect(firstBox.current).toBe(
      screen.getByRole("checkbox", { name: "grill" }),
    );
  });
});

describe("GroupedList read-only", () => {
  const PREFLIGHT: GroupedListGroup[] = [
    {
      tone: "attention",
      legend: "Loses work · 1",
      id: "cost",
      rows: [
        {
          key: "acme",
          name: "acme-api",
          value: "v1.0.0",
          sentence: "Nothing recorded. May lose work.",
        },
      ],
    },
    {
      tone: "failed",
      legend: "Can't be removed · 1",
      rows: [
        {
          key: "etl",
          name: "legacy-etl",
          problem: {
            tone: "failed",
            label: "Not registered",
            message: "Register it.",
          },
        },
      ],
    },
  ];

  it("draws each group by its legend with its rows, and nothing to press", () => {
    render(<GroupedList groups={PREFLIGHT} checklist={null} live={null} />);

    const cost = screen.getByRole("group", { name: "Loses work · 1" });
    expect(cost).toHaveTextContent("acme-api");
    expect(cost).toHaveTextContent("v1.0.0");
    expect(cost).toHaveTextContent("Nothing recorded. May lose work.");
    expect(cost).toHaveAttribute("id", "cost");
    expect(
      screen.getByRole("group", { name: "Can't be removed · 1" }),
    ).toHaveTextContent("Not registered");
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(document.querySelector("[tabindex]")).toBeNull();
  });

  it("draws a group the dialog already names without a legend", () => {
    render(
      <GroupedList
        groups={[
          {
            tone: "neutral",
            legend: null,
            rows: [{ key: "claude", name: "Claude Code", id: "row-claude" }],
          },
        ]}
        checklist={null}
        live={null}
      />,
    );

    expect(document.querySelector("legend")).toBeNull();
    expect(screen.getByRole("listitem")).toHaveAttribute("id", "row-claude");
  });

  it("marks a row whose own reading differs from its group's with that glyph", () => {
    render(
      <GroupedList
        groups={[
          {
            tone: "neutral",
            legend: null,
            rows: [
              { key: "claude", name: "Claude Code" },
              { key: "codex", name: "Codex", tone: "attention" },
            ],
          },
        ]}
        checklist={null}
        live={null}
      />,
    );

    const [clean, costly] = screen.getAllByRole("listitem");
    expect(clean).toHaveTextContent(/^Claude Code$/);
    expect(costly).toHaveTextContent("⚠");
  });

  it("draws a problem's mark as the row's only one", () => {
    render(
      <GroupedList
        groups={[
          {
            tone: "neutral",
            legend: null,
            rows: [
              {
                key: "codex",
                name: "Codex",
                tone: "attention",
                problem: {
                  tone: "attention",
                  label: "Choose a copy",
                  message: "Select the copy to import.",
                },
              },
            ],
          },
        ]}
        checklist={null}
        live={null}
      />,
    );

    expect(screen.getByRole("listitem")).toHaveTextContent(
      /^Codex⚠Choose a copySelect the copy to import\.$/,
    );
  });

  it("is heard as its rows arrive, in a region named apart from its siblings", () => {
    const groups = (names: string[]): GroupedListGroup[] => [
      {
        tone: "neutral",
        legend: null,
        rows: names.map((name) => ({ key: name, name })),
      },
    ];
    const { rerender } = render(
      <GroupedList groups={groups([])} checklist={null} live="Other copies" />,
    );
    const region = screen.getByRole("status", { name: "Other copies" });

    rerender(
      <GroupedList
        groups={groups(["Cursor"])}
        checklist={null}
        live="Other copies"
      />,
    );

    expect(region).toHaveTextContent("Cursor");
  });

  it("mounts no live region unless asked", () => {
    render(<GroupedList groups={PREFLIGHT} checklist={null} live={null} />);

    expect(screen.queryByRole("status")).toBeNull();
  });

  it("draws no fold control on a list without slots", () => {
    render(<GroupedList groups={PREFLIGHT} checklist={null} live={null} />);

    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("GroupedList with fixed slots", () => {
  const SLOTTED = [
    {
      tone: "neutral" as const,
      legend: "Addition · 2",
      rows: [
        {
          key: "research",
          name: "research",
          slots: ["Skill", "Grace"],
          problem: null,
        },
        {
          key: "review",
          name: "review",
          slots: ["Prompt", "Ada"],
          problem: null,
        },
      ],
    },
    {
      tone: "neutral" as const,
      legend: "Deletion · 1",
      rows: [
        {
          key: "grill",
          name: "grill",
          slots: ["Skill", "Linus"],
          problem: null,
        },
      ],
    },
  ];

  const slotted = () =>
    render(
      <GroupedList
        groups={SLOTTED}
        checklist={null}
        slots={[22, 20]}
        live={null}
      />,
    );

  it("shows each row's name, then its slot values in order", () => {
    slotted();

    const row = screen.getByText("review").closest("li");
    expect(row).toHaveTextContent(/^reviewPromptAda$/);
  });

  it("starts every group open, its legend on a fold control", () => {
    slotted();

    expect(
      screen.getByRole("button", { name: "Addition · 2" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      within(screen.getByRole("group", { name: "Addition · 2" })).getByText(
        "research",
      ),
    ).toBeVisible();
  });

  it("folds one group and leaves the others open", async () => {
    slotted();
    const fold = screen.getByRole("button", { name: "Addition · 2" });

    await userEvent.click(fold);

    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("research")).not.toBeVisible();
    expect(screen.getByText("grill")).toBeVisible();

    await userEvent.click(fold);
    expect(screen.getByText("research")).toBeVisible();
  });
});

describe("a refused row", () => {
  type Refused<Row> = {
    tone: "failed";
    legend: string;
    rows: readonly (Row & { key: string; name: string })[];
  };

  it("can't exist without its problem, and takes no other text or control", () => {
    expectTypeOf<Refused<{ problem: Problem }>>().toExtend<GroupedListGroup>();
    expectTypeOf<Refused<unknown>>().not.toExtend<GroupedListGroup>();
    expectTypeOf<
      Refused<{ sentence: string }>
    >().not.toExtend<GroupedListGroup>();
    expectTypeOf<
      Refused<{ problem: Problem; sentence: string }>
    >().not.toExtend<GroupedListGroup>();
    expectTypeOf<
      Refused<{ problem: Problem; choice: ReactElement }>
    >().not.toExtend<GroupedListGroup>();
    expectTypeOf<
      Refused<{ problem: Problem; control: () => ReactElement }>
    >().not.toExtend<GroupedListGroup>();
  });
});
