import type { Meta, StoryObj } from "@storybook/react-vite";
import { BandStatus } from "./band-status";

const meta = {
  title: "Core/BandStatus",
  component: BandStatus,
  args: {
    family: "attention",
    word: null,
    counts: [
      {
        word: "Behind",
        count: 2,
        family: "attention",
        filter: { pressed: false, onToggle: () => {} },
      },
      {
        word: "Local edits",
        count: 1,
        family: "attention",
        filter: { pressed: true, onToggle: () => {} },
      },
    ],
    countsShown: true,
    writing: false,
    measured: false,
  },
} satisfies Meta<typeof BandStatus>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Counts: Story = {};

export const Healthy: Story = {
  args: { family: "good", word: "Up to date", counts: [] },
};

export const DotOnly: Story = { args: { countsShown: false } };
