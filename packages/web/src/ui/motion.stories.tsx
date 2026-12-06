import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ActionsMenu } from "./actions-menu";
import { Button } from "./button";
import { createDataTableColumns, DataTable } from "./data-table";
import { SelectionBar } from "./selection-bar";

function FloatInReference() {
  const [replays, setReplays] = useState(0);
  return (
    <div style={{ display: "grid", gap: 24, width: 560 }}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <ActionsMenu
          label="Actions for be-ambitious"
          items={[
            { label: "Update target", onSelect: () => {} },
            { label: "Copy ref", onSelect: () => {} },
            { label: "Remove…", onSelect: () => {}, danger: true },
          ]}
        />
      </div>
      <div>
        <Button variant="quiet" onClick={() => setReplays(replays + 1)}>
          Replay the selection bar
        </Button>
      </div>
      <SelectionBar key={replays} count={2} onClear={() => {}}>
        <Button variant="quiet">Deploy skills</Button>
      </SelectionBar>
    </div>
  );
}

type Skill = { name: string; source: string };

const SKILLS: Skill[] = [
  { name: "be-ambitious", source: "fimoklei/skills" },
  { name: "drawio", source: "jgraph/drawio-mcp" },
  { name: "learnings", source: "fimoklei/skills" },
  { name: "tldr", source: "fimoklei/skills" },
  { name: "unslop", source: "fimoklei/skills" },
];

const SKILL_COLUMNS = createDataTableColumns<Skill>((helper) => [
  helper.accessor("name", { header: "Name" }),
  helper.accessor("source", { header: "Source" }),
]);

function RowArriveReference() {
  const [replays, setReplays] = useState(0);
  return (
    <div style={{ display: "grid", gap: 24, width: 560 }}>
      <div>
        <Button variant="quiet" onClick={() => setReplays(replays + 1)}>
          Replay the rows
        </Button>
      </div>
      <DataTable
        key={replays}
        label="Skills table"
        columns={SKILL_COLUMNS}
        data={SKILLS}
        getRowId={(row) => row.name}
        arriving
      />
    </div>
  );
}

const meta = {
  title: "Core/Motion",
  component: FloatInReference,
  parameters: {
    docs: {
      description: {
        component:
          "The cockpit's named motions, one story each. motion.ts names them and motion.css declares each one inside the no-preference block. The hover colour transition and the spinner are the two motions this module does not own.",
      },
    },
  },
} satisfies Meta<typeof FloatInReference>;

export default meta;

type Story = StoryObj<typeof meta>;

export const FloatIn: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "150 ms in, 120 ms out. Open the ⋯ menu: it fades in, moves 4px away from its control and grows from 97%. Press Replay: the selection bar rises 4px.",
      },
    },
  },
};

export const RowArrive: Story = {
  render: () => <RowArriveReference />,
  parameters: {
    docs: {
      description: {
        story:
          "240 ms per row, the whole sequence within 400 ms. After a pressed Re-read or a screen's first read, the rows that replace the skeleton fade in and rise 4px, one after another; rows past the eighth start with the eighth. A read nobody pressed shows its rows at once. Press Replay to see it again.",
      },
    },
  },
};
