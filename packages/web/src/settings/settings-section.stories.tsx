import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CATEGORIES_SENTENCE,
  MANAGE_CATEGORIES,
  NO_CATEGORIES,
  NO_CATEGORIES_SENTENCE,
} from "../categories/categories-copy";
import { Button } from "../ui/button";
import { EmptyState } from "../ui/empty-state";
import { SettingsRow } from "./settings-row";
import { SettingsSection } from "./settings-section";

const meta = {
  title: "Settings/SettingsSection",
  component: SettingsSection,
  args: {
    title: "Connected Harness",
    children: (
      <>
        <SettingsRow name="Local clone" value="/Users/me/Projects/harness" />
        <SettingsRow name="GitHub repository" value="acme/harness" />
        <SettingsRow name="Latest release" value="v1.4.0" />
      </>
    ),
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 640 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SettingsSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Plain: Story = { args: { action: undefined } };

// The action sits beside the facts it refreshes (#995).
export const WithAction: Story = {
  args: { action: <Button variant="quiet">Re-read Skills</Button> },
};

export const WithDescription: Story = {
  args: {
    title: MANAGE_CATEGORIES,
    description: CATEGORIES_SENTENCE,
    list: true,
    listLabel: "Categories",
    children: (
      <>
        <SettingsRow name="Code review" listItem />
        <SettingsRow name="Planning" listItem />
      </>
    ),
  },
};

export const EmptyWithDescription: Story = {
  args: {
    title: MANAGE_CATEGORIES,
    description: CATEGORIES_SENTENCE,
    children: (
      <EmptyState
        title={NO_CATEGORIES}
        description={NO_CATEGORIES_SENTENCE}
        headingLevel={3}
      />
    ),
  },
};

export const WithoutRows: Story = {
  args: {
    title: MANAGE_CATEGORIES,
    description: CATEGORIES_SENTENCE,
    busy: true,
    children: undefined,
  },
};
