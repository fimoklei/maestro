import type { Meta, StoryObj } from "@storybook/react-vite";
import { MarkedText } from "./marked-text";

const meta = {
  title: "Core/MarkedText",
  component: MarkedText,
  args: {
    text: "workflow-commit",
    ranges: [
      [0, 8],
      [9, 15],
    ],
  },
} satisfies Meta<typeof MarkedText>;

export default meta;

type Story = StoryObj<typeof meta>;

export const InAName: Story = {
  render: (args) => (
    <span className="block w-64 truncate font-medium text-gray-12 text-row">
      <MarkedText {...args} />
    </span>
  ),
};

export const InADescriptionSnippet: Story = {
  args: { text: "…about to be made.", ranges: [[13, 17]] },
  render: (args) => (
    <span className="block w-64 truncate text-gray-11 text-row">
      <MarkedText {...args} />
    </span>
  ),
};

export const TypoForgiven: Story = {
  args: {
    text: "Use whenever a commit is about to be made.",
    ranges: [[15, 21]],
  },
  render: (args) => (
    <span className="block w-64 truncate text-gray-11 text-row">
      <MarkedText {...args} />
    </span>
  ),
};
