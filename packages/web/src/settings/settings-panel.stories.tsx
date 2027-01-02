import type { Meta, StoryObj } from "@storybook/react-vite";
import { RefreshCw } from "lucide-react";
import {
  CATEGORIES_SENTENCE,
  MANAGE_CATEGORIES,
} from "../categories/categories-copy";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/icon-button";
import { SettingsPanel } from "./settings-panel";
import { SettingsRow } from "./settings-row";
import { SettingsSection } from "./settings-section";

const meta = {
  title: "Settings/SettingsPanel",
  component: SettingsPanel,
  args: { title: "Harness location" },
  decorators: [
    (Story) => (
      <div style={{ height: 480 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SettingsPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

// A page with its heading only.
export const Empty: Story = { args: { title: "Appearance" } };

export const WithSection: Story = {
  args: {
    children: (
      <SettingsSection title="Location">
        <SettingsRow name="Local clone" value="/Users/me/Projects/harness" />
      </SettingsSection>
    ),
  },
};

const categoriesArgs = (busy: boolean): Story["args"] => ({
  title: "Categories",
  action: (
    <>
      <IconButton label="Re-read Categories" busy={busy}>
        <Icon of={RefreshCw} />
      </IconButton>
      <Button>Add category</Button>
    </>
  ),
  children: (
    <SettingsSection
      title={MANAGE_CATEGORIES}
      description={CATEGORIES_SENTENCE}
      list
      listLabel="Categories"
      busy={busy}
    >
      <SettingsRow name="Code review" listItem />
      <SettingsRow name="Planning" listItem />
    </SettingsSection>
  ),
});

export const WithActions: Story = { args: categoriesArgs(false) };

export const ReadingWithActions: Story = { args: categoriesArgs(true) };
