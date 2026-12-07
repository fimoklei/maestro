import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  PINNED_EDITS_STEP,
  RESTORE_RELEASED_FILES_STEP,
} from "../deploy-state/remove-edits-notice-copy";
import { skillMark } from "../deploy-state/skill-mark";
import { ReachCard } from "./reach-card";

const UP_TO_DATE = skillMark(undefined, "up-to-date");

// The card's content alone; HoverCard's own story shows it floating.
const meta = {
  title: "Skills/ReachCard",
  component: ReachCard,
  args: {
    count: 4,
    unreadable: false,
    deployments: [
      { label: "Global", release: "v1.4.0", mark: UP_TO_DATE, step: null },
      {
        label: "maestro",
        release: "v1.3.2",
        mark: skillMark("local-edits", "behind"),
        step: RESTORE_RELEASED_FILES_STEP,
      },
      {
        label: "harness",
        release: "v1.3.2",
        mark: skillMark(undefined, "behind"),
        step: null,
      },
      { label: "site", release: "v1.4.0", mark: UP_TO_DATE, step: null },
    ],
  },
  decorators: [
    (Story) => (
      <div className="w-72 rounded-float border border-gray-7 bg-gray-2 p-cell text-meta">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ReachCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const MoreThanShown: Story = {};

export const PinnedPerSkillEdits: Story = {
  args: {
    count: 2,
    deployments: [
      {
        label: "maestro",
        release: "v1.3.2",
        mark: skillMark("local-edits", "up-to-date"),
        step: PINNED_EDITS_STEP,
      },
      {
        label: "site",
        release: "v1.4.0",
        mark: skillMark("edits-in-harness", "up-to-date"),
        step: RESTORE_RELEASED_FILES_STEP,
      },
    ],
  },
};

export const NotDeployed: Story = { args: { count: 0, deployments: [] } };

export const TargetNotRead: Story = {
  args: {
    count: 1,
    unreadable: true,
    deployments: [
      {
        label: "Global",
        release: "v1.4.0",
        mark: skillMark(undefined, "unknown"),
        step: null,
      },
    ],
  },
};
