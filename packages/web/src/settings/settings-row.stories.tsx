import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../ui/button";
import { SettingsRow } from "./settings-row";

const meta = {
  title: "Settings/SettingsRow",
  component: SettingsRow,
  args: { name: "Local clone", value: "/Users/me/Projects/harness" },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 640 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SettingsRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const MachineValue: Story = {};

// A plain word is never set in Geist Mono.
export const PlainValue: Story = {
  args: {
    name: "GitHub repository",
    value: "Couldn't read",
    machine: false,
  },
};

export const WithControl: Story = {
  args: {
    name: "Change Harness location",
    description: "Point Maestro at another local Harness clone.",
    value: undefined,
    control: <Button variant="quiet">Change Harness location</Button>,
  },
};

export const ListRowWithLongName: Story = {
  args: {
    name: "Planning and preparation of long running platform work",
    value: undefined,
    listItem: true,
    control: (
      <>
        <span className="font-ui text-gray-11 text-row">
          12 skills · 4 prompts
        </span>
        <Button variant="ghost" size="icon" aria-label="Actions">
          ⋮
        </Button>
      </>
    ),
  },
  decorators: [
    (Story) => (
      <ul>
        <Story />
      </ul>
    ),
  ],
};
