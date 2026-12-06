import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScrollRegion } from "./scroll-region";

const rows = Array.from({ length: 40 }, (_, index) => `Row ${index + 1}`);

const meta = {
  title: "Shell/ScrollRegion",
  component: ScrollRegion,
  args: {
    className: "border border-edge bg-gray-1",
    children: rows.map((row) => (
      <div
        key={row}
        className="border-edge border-b px-panel py-tight text-gray-12 text-row"
      >
        {row}
      </div>
    )),
  },
  decorators: [
    (Story) => (
      <div style={{ height: 320, display: "flex", flexDirection: "column" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ScrollRegion>;

export default meta;

type Story = StoryObj<typeof meta>;

export const LongList: Story = {};

export const Landmark: Story = {
  args: { as: "aside", "aria-label": "Navigation" },
};
