import type { Meta, StoryObj } from "@storybook/react-vite";
import { Dialog } from "./dialog";
import { DialogTable } from "./dialog-table";
import { GroupedList } from "./grouped-list";

const meta = {
  title: "Shell/Dialog",
  component: Dialog,
  args: {
    title: "Update target",
    version: null,
    announce: false,
    phase: "idle",
    action: {
      label: "Update target",
      verb: "update",
      tone: "primary",
      unavailable: null,
      onRun: () => {},
    },
    failure: null,
    description: null,
    fieldsChanged: false,
    onClose: () => {},
    band: null,
    below: null,
    children: <p className="m-0">The target moves to the latest release.</p>,
  },
} satisfies Meta<typeof Dialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

// Focus opens on Cancel, so Enter never confirms by accident.
export const Destructive: Story = {
  args: {
    title: "Remove tdd",
    version: "v1.2.0",
    action: {
      label: "Remove skill",
      verb: "remove",
      tone: "danger",
      unavailable: null,
      onRun: () => {},
    },
  },
};

export const Running: Story = {
  args: { phase: "running" },
};

// The action keeps its label; its tooltip states the cause.
export const Unavailable: Story = {
  args: {
    action: {
      label: "Update target",
      verb: "update",
      tone: "primary",
      unavailable: "Check Discard local edits to update this target.",
      onRun: () => {},
    },
  },
};

export const Failure: Story = {
  args: {
    failure: {
      level: "error",
      label: "Target not updated",
      message: "Nothing changed. Select Update target to try again.",
    },
  },
};

// Once an outcome shows and nothing is left to run, Close is the one step.
export const Outcome: Story = {
  args: { phase: "outcome", action: null },
};

export const OutcomeWithAnotherRound: Story = {
  args: {
    title: "Import skills",
    phase: "outcome",
    action: null,
    again: { label: "Import another skill", onRun: () => {} },
  },
};

const DEPLOY_GROUPS = (
  <GroupedList
    live={null}
    checklist={null}
    groups={[
      {
        tone: "neutral",
        legend: "To deploy · 2",
        rows: [
          { key: "grilling", name: "grilling" },
          { key: "prototype", name: "prototype" },
        ],
      },
      {
        tone: "neutral",
        legend: "Already up to date · 1",
        rows: [{ key: "wayfinder", name: "wayfinder" }],
      },
    ]}
  />
);

export const WithBand: Story = {
  args: {
    title: "Deploy 3 skills",
    children: <p className="m-0">Target: maestro</p>,
    band: DEPLOY_GROUPS,
  },
};

export const WithBandAndBelow: Story = {
  args: {
    title: "Deploy 3 skills",
    children: null,
    band: DEPLOY_GROUPS,
    below: (
      <p className="m-0 text-gray-11 text-meta">
        To keep the edits instead, cancel this update and select Import local
        edits.
      </p>
    ),
    failure: {
      level: "error",
      label: "Target not updated",
      message: "Nothing changed. Select Update target to try again.",
    },
  },
};

export const WithTableBelow: Story = {
  args: {
    title: "Publish release",
    children: null,
    band: DEPLOY_GROUPS,
    below: (
      <DialogTable
        label="Pending release"
        heading={{ label: "Pending release", count: 2 }}
        placement="panel"
        columns={[
          { name: "Skill", width: null },
          { name: "Change", width: 24 },
          { name: "Author", width: 18 },
        ]}
        rows={[
          {
            key: "research",
            cells: ["research", "Addition", "Grace"],
            problems: [],
          },
          {
            key: "grilling",
            cells: ["grilling", "Deletion", "Linus"],
            problems: [],
          },
        ]}
      />
    ),
  },
};
