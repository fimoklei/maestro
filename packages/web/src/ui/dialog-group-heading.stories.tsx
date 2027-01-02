import type { Meta, StoryObj } from "@storybook/react-vite";
import { DialogGroupHeading } from "./dialog-group-heading";

const meta = {
  title: "Shell/DialogGroupHeading",
  component: DialogGroupHeading,
  decorators: [
    (Story) => (
      <div className="flex w-full max-w-dialog-frame flex-col border-edge border-y bg-gray-2">
        <Story />
      </div>
    ),
  ],
  args: {
    as: "h3",
    label: "To deploy",
    count: 2,
    dot: null,
    note: null,
    fold: null,
  },
} satisfies Meta<typeof DialogGroupHeading>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Plain: Story = {};

export const OverGroups: Story = {
  args: { label: "Compared with v2.0.0", count: null, headsGroups: true },
};

export const WithStatusDot: Story = {
  args: { label: "Not proposed", count: 1, dot: "failed" },
};
