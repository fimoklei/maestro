import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";
import { skillMark } from "../deploy-state/skill-mark";
import type { DriftStatus } from "../drift/drift-view-model";
import type { DeployedRollup } from "../inventory/deployed-rollup";
import type { SkillDeployment } from "../inventory/skill-deployments";
import { SkillDetailPane } from "./skill-detail-pane";

const target = (
  label: string,
  release: string,
  status: DriftStatus,
): SkillDeployment => ({
  label,
  release,
  version: release,
  status,
  mark: skillMark(undefined, status),
  bucket: status === "behind" ? "behind" : "up-to-date",
  edited: false,
  target: { kind: "repo", repoPath: label },
  removeTarget: { kind: "repo", repoPath: label, name: label },
  updateName: label,
  rowId: `repo:${label}`,
  updatable: status === "behind",
});

const rollup = (counts: Partial<DeployedRollup>): DeployedRollup => ({
  targetCount: 0,
  behindCount: 0,
  newerReleaseCount: 0,
  unknownCount: 0,
  localEditsCount: 0,
  editsInHarnessCount: 0,
  ...counts,
});

const meta = {
  title: "Skills/SkillDetailPane",
  component: SkillDetailPane,
  args: {
    primitive: {
      type: "skill",
      name: "tdd",
      path: ".apm/skills/tdd",
      pendingRelease: null,
      description:
        'Test-driven development. Use when the user wants to build features or fix bugs test-first, mentions "red-green-refactor", or wants integration tests.',
    },
    waiting: null,
    rollup: rollup({ targetCount: 3, behindCount: 1, newerReleaseCount: 1 }),
    latestRelease: { known: true, version: "v1.4.0" },
    state: {
      kind: "behind",
      count: 1,
      total: 3,
      from: "v1.3.2",
      to: "v1.4.0",
      updatable: true,
    },
    category: "Planning",
    footMenu: null,
    barHoldsPrimary: false,
    listHeadingRef: null,
    targetItems: (deployment) => [
      ...(deployment.updatable
        ? [{ label: "Update target", onSelect: () => {} }]
        : []),
      { label: "View Deploy-state", onSelect: () => {} },
      { label: "Remove from target", danger: true, onSelect: () => {} },
    ],
    footItems: [
      { label: "Deploy skill", onSelect: () => {} },
      { label: "Remove from all 3 targets", danger: true, onSelect: () => {} },
    ],
    position: { index: 3, count: 36 },
    onClose: () => {},
    getTriggerElement: () => null,
    deployments: [
      target("Claude Code", "v1.4.0", "up-to-date"),
      target("Codex", "v1.3.2", "behind"),
      target("maestro", "v1.4.0", "up-to-date"),
    ],
  },
  decorators: [
    (Story) => (
      <div style={{ height: 560, display: "flex" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SkillDetailPane>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Deployed: Story = {};

// An edited copy outranks the behind one: Update target would discard it.
export const LocalEdits: Story = {
  args: {
    rollup: rollup({
      targetCount: 3,
      localEditsCount: 1,
      newerReleaseCount: 1,
    }),
    state: { kind: "local-edits", count: 1, total: 3 },
    deployments: [
      target("Claude Code", "v1.4.0", "up-to-date"),
      {
        ...target("Codex", "v1.3.2", "behind"),
        bucket: "local-edits",
        edited: true,
        mark: skillMark("local-edits", "behind"),
      },
      target("maestro", "v1.4.0", "up-to-date"),
    ],
  },
};

export const NotDeployed: Story = {
  args: {
    rollup: rollup({}),
    state: null,
    deployments: [],
    footItems: [{ label: "Deploy skill", onSelect: () => {} }],
  },
};

export const PartialReach: Story = {
  args: {
    rollup: rollup({ targetCount: 1, pending: true }),
    state: null,
    footItems: [{ label: "Deploy skill", onSelect: () => {} }],
    deployments: [target("Claude Code", "v1.4.0", "up-to-date")],
  },
};

// A target's read failed: the list may miss a target, and says so.
export const SomeTargetsNotRead: Story = {
  args: {
    rollup: rollup({ targetCount: 1, unreadable: true }),
    state: { kind: "up-to-date" },
    footItems: [{ label: "Deploy skill", onSelect: () => {} }],
    deployments: [target("Claude Code", "v1.4.0", "up-to-date")],
  },
};

// The next-step sentence links the Harness screen, so it needs a router.
export const PendingRelease: Story = {
  args: {
    waiting: {
      type: "skill",
      name: "tdd",
      stage: "pending-release",
      change: "edit",
      renamedTo: null,
    },
  },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};

export const DeletionInReview: Story = {
  args: {
    waiting: {
      type: "skill",
      name: "tdd",
      stage: "pending-review",
      change: "deletion",
      renamedTo: null,
    },
  },
  decorators: PendingRelease.decorators,
};
