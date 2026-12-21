import type { Meta, StoryObj } from "@storybook/react-vite";
import { FOCUS_RING } from "./focus-ring";
import { ShortenedText } from "./shortened-text";

const meta = {
  title: "Core/ShortenedText",
  component: ShortenedText,
  args: { text: "tdd" },
  decorators: [
    (Story) => (
      <div style={{ width: 160 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ShortenedText>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Fits: Story = {};

export const Shortened: Story = {
  args: { text: "keep-release-notes-in-step-with-every-deployed-skill" },
};

export const Focusable: Story = {
  args: { ...Shortened.args, focusable: true, className: FOCUS_RING },
};
