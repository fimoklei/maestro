import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ChoiceCards } from "./choice-cards";

const OPTIONS = [
  { value: "patch", label: "Patch", detail: "v1.2.4" },
  { value: "minor", label: "Minor", detail: "v1.3.0" },
  { value: "major", label: "Major", detail: "v2.0.0" },
] as const;

type Step = (typeof OPTIONS)[number]["value"];

function InBand() {
  const [value, setValue] = useState<Step>("major");
  return (
    <div className="max-w-dialog-frame border-edge border-y bg-gray-2">
      <ChoiceCards
        label="Version step"
        options={OPTIONS}
        value={value}
        onChange={setValue}
        note="A skill was deleted or renamed."
      />
    </div>
  );
}

const meta = {
  title: "UI/ChoiceCards",
  component: InBand,
} satisfies Meta<typeof InBand>;

export default meta;
type Story = StoryObj<typeof meta>;

export const VersionStep: Story = {};
