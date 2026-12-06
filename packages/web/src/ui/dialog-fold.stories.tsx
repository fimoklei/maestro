import type { Meta, StoryObj } from "@storybook/react-vite";
import { DialogFold } from "./dialog-fold";

const meta = {
  title: "Shell/DialogFold",
  component: DialogFold,
  decorators: [
    (Story) => (
      <div className="flex w-full max-w-dialog-frame flex-col bg-gray-1 p-dialog">
        <Story />
      </div>
    ),
  ],
  args: {
    label: "Unchanged",
    count: 3,
    note: null,
    items: [
      { name: "grill", url: null },
      { name: "brief", url: null },
      { name: "worktree", url: null },
    ],
  },
} satisfies Meta<typeof DialogFold>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Plain: Story = {};

export const WithNoteAndLinks: Story = {
  args: {
    label: "New in this release",
    count: 1,
    note: "not added",
    items: [
      {
        name: "wizard",
        url: "https://github.com/acme/harness/tree/v0.3.4/.apm/skills/wizard",
      },
    ],
  },
};
