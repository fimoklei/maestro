import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown, FolderInput } from "lucide-react";
import { BandAction } from "../ui/band-action";
import { Button } from "../ui/button";
import { IMPORT } from "../ui/control-labels";
import { Icon } from "../ui/icon";
import { ImportMenu } from "./import-menu";

const meta = {
  title: "Harness/ImportMenu",
  component: ImportMenu,
  args: {
    trigger: <BandAction icon={FolderInput} label={IMPORT} menu={true} />,
    onOpen: () => {},
  },
} satisfies Meta<typeof ImportMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const TopBar: Story = {};

export const EmptyState: Story = {
  args: {
    trigger: (
      <Button variant="quiet">
        {IMPORT}
        <Icon of={ChevronDown} className="text-gray-11" />
      </Button>
    ),
  },
};
