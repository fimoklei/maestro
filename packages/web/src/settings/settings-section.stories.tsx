import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CATEGORIES_SENTENCE,
  NO_CATEGORIES,
  NO_CATEGORIES_SENTENCE,
} from "../categories/categories-copy";
import { Button } from "../ui/button";
import { EmptyState } from "../ui/empty-state";
import { SettingsRow } from "./settings-row";
import { SettingsSection, type SettingsSectionProps } from "./settings-section";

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
} satisfies Meta<SettingsSectionProps>;

export default meta;

type Story = StoryObj<SettingsSectionProps>;

export const Plain: Story = { args: { action: undefined } };

// The action sits beside the facts it refreshes (#995).
export const WithAction: Story = {
  args: { action: <Button variant="quiet">Re-read Skills</Button> },
};

export const WithoutHeading: Story = {
  render: () => (
    <SettingsSection label="Categories" list footnote={CATEGORIES_SENTENCE}>
      <SettingsRow name="Code review" listItem />
      <SettingsRow name="Planning" listItem />
    </SettingsSection>
  ),
};

export const WithoutHeadingEmpty: Story = {
  render: () => (
    <SettingsSection label="Categories" footnote={CATEGORIES_SENTENCE}>
      <EmptyState
        title={NO_CATEGORIES}
        description={NO_CATEGORIES_SENTENCE}
        headingLevel={2}
      />
    </SettingsSection>
  ),
};

export const WithoutHeadingOrRows: Story = {
  render: () => (
    <SettingsSection label="Categories" busy footnote={CATEGORIES_SENTENCE} />
  ),
};
