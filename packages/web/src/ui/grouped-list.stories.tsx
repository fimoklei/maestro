import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { GroupedList } from "./grouped-list";
import { machine, phrase } from "./phrase";

const meta = {
  title: "Shell/GroupedList",
  component: GroupedList,
  decorators: [
    (Story) => (
      <div className="flex w-full max-w-dialog-frame flex-col border-edge border-y bg-gray-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GroupedList>;

export default meta;

type Story = StoryObj<ComponentProps<typeof GroupedList>>;

export const Checklist: Story = {
  args: {
    live: null,
    groups: [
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
        legend: "⚠ Undoes newer Harness changes · 1",
        rows: [
          {
            key: "grill",
            name: "grill",
            sentence: "Deployed from release v0.3.1.",
          },
        ],
      },
      {
        tone: "failed",
        legend: "✕ Can't be imported · 1",
        rows: [
          {
            key: "brief",
            name: "brief",
            problem: {
              tone: "failed",
              label: "Copies differ",
              message: "Make the Claude Code and Codex copies the same.",
            },
          },
        ],
      },
    ],
    checklist: {
      checked: new Set(["tdd", "jobs"]),
      onToggle: () => {},
      isRunning: false,
      firstBox: null,
    },
  },
};

const rowControl = (name: string) => (describedBy: string | undefined) => (
  <button
    type="button"
    aria-describedby={describedBy}
    aria-label={`Set category for ${name}`}
    className="h-6 rounded-control border border-gray-7 px-tight text-gray-11 text-meta"
  >
    No category
  </button>
);

export const ChecklistWithProblems: Story = {
  args: {
    live: null,
    groups: [
      {
        tone: "attention",
        legend: "⚠ Already in the Harness · 1",
        rows: [
          {
            key: "review",
            name: "review",
            sentence: "Replaces the one in the Harness",
            control: rowControl("review"),
            problem: {
              tone: "failed",
              label: "Category not added",
              message: "Add the category again.",
            },
          },
        ],
      },
      {
        tone: "failed",
        legend: "✕ Can't be imported · 1",
        rows: [
          {
            key: "brief",
            name: "brief",
            problem: {
              tone: "failed",
              label: "No SKILL.md",
              message: phrase`Add a SKILL.md to ${machine("/Users/developer/Projects/acme/platform-services/.claude/skills/brief")}, then select Import skills again.`,
            },
          },
        ],
      },
    ],
    checklist: {
      checked: new Set(["review"]),
      onToggle: () => {},
      isRunning: false,
      firstBox: null,
    },
  },
};

// Each row ends in its own control; a refused row has none, its reason wraps.
export const ChecklistWithControls: Story = {
  args: {
    live: null,
    groups: [
      {
        tone: "neutral",
        legend: "Can be imported · 1",
        rows: [{ key: "tdd", name: "tdd", control: rowControl("tdd") }],
      },
      {
        tone: "attention",
        legend: "⚠ Already in the Harness · 1",
        rows: [
          {
            key: "review",
            name: "review",
            sentence: "Replaces the one in the Harness",
            control: rowControl("review"),
          },
        ],
      },
      {
        tone: "failed",
        legend: "✕ Can't be imported · 1",
        rows: [
          {
            key: "brief",
            name: "brief",
            problem: {
              tone: "failed",
              label: "No SKILL.md",
              message: "Add a SKILL.md, then select Import skills again.",
            },
          },
        ],
      },
    ],
    checklist: {
      checked: new Set(["tdd"]),
      onToggle: () => {},
      isRunning: false,
      firstBox: null,
    },
  },
};

// A long name beside a long sentence: both wrap, neither is cut off.
export const ChecklistLongName: Story = {
  args: {
    live: null,
    groups: [
      {
        tone: "attention",
        legend: null,
        rows: [
          {
            key: "tdd",
            name: "Discard local edits for tdd in ~/.claude/skills",
            sentence:
              "tdd has local edits. This update replaces them with release v0.3.4.",
          },
          {
            key: "jobs",
            name: "Overwrite unverified copy for jobs in ~/.agents/skills",
            sentence: "jobs couldn't be verified. This update overwrites it.",
          },
        ],
      },
    ],
    checklist: {
      checked: new Set(),
      onToggle: () => {},
      isRunning: false,
      firstBox: null,
    },
  },
};

// A preflight: what the removal costs and what it refuses.
export const ReadOnly: Story = {
  args: {
    live: null,
    groups: [
      {
        tone: "attention",
        legend: "⚠ Loses work · 1",
        rows: [
          {
            key: "acme-api",
            name: "acme-api",
            value: "v1.0.0",
            sentence: "Nothing recorded. May lose work.",
          },
        ],
      },
      {
        tone: "failed",
        legend: "✕ Can't be removed · 1",
        rows: [
          {
            key: "legacy-etl",
            name: "legacy-etl",
            problem: {
              tone: "failed",
              label: "Repository not registered",
              message: "Register the repository, then remove the skill again.",
            },
          },
        ],
      },
    ],
    checklist: null,
  },
};

export const ReadOnlyWithSlots: Story = {
  args: {
    live: null,
    checklist: null,
    slots: [22, 20],
    groups: [
      {
        tone: "neutral",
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
            problem: {
              tone: "failed",
              label: "Change not proposed",
              message:
                "Check that you can push to the Harness on GitHub, then select Propose change again.",
            },
          },
        ],
      },
      {
        tone: "neutral",
        legend: "Rename · 1",
        rows: [
          {
            key: "test-first",
            name: "red-green → test-first",
            slots: ["Skill", "Unknown"],
            problem: null,
          },
        ],
      },
    ],
  },
};

// Rows named by a path; a row the action leaves alone is muted.
export const ReadOnlyPaths: Story = {
  args: {
    live: null,
    checklist: null,
    groups: [
      {
        tone: "neutral",
        legend: "Writes to",
        rows: [
          { key: "claude", name: "~/.claude/skills", machineName: true },
          {
            key: "agents",
            name: "~/.agents/skills",
            machineName: true,
            muted: true,
            sentence: "Codex not detected · not written",
          },
        ],
      },
    ],
  },
};
