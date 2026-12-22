import type { Meta, StoryObj } from "@storybook/react-vite";
import { BandAge } from "./band-age";

const meta = {
  title: "Core/BandAge",
  component: BandAge,
  args: { age: "4 min ago" },
} satisfies Meta<typeof BandAge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
