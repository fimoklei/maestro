import type { Meta, StoryObj } from "@storybook/react-vite";
import { Consent } from "./consent";

const meta = {
  title: "UI/Consent",
  component: Consent,
  args: {
    consent: {
      label: "Replace the prompt in the Harness",
      sentence: "The Harness already contains a prompt with this name.",
      checked: false,
      disabled: false,
      onToggle: () => {},
    },
    frame: "field",
  },
  decorators: [
    (Story) => (
      <div style={{ width: 448, display: "flex", flexDirection: "column" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Consent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const UnderField: Story = {};

export const UnderRow: Story = { args: { frame: "row" } };

export const Checked: Story = {
  args: { consent: { ...meta.args.consent, checked: true } },
};
