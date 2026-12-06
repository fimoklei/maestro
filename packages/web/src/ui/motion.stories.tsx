import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ActionsMenu } from "./actions-menu";
import { BandRow } from "./band";
import { Button } from "./button";
import { SelectionBar } from "./selection-bar";
import { StatusBadge } from "./status-badge";
import { reading } from "./status-reading";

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

function WritePulseReference() {
  const [replays, setReplays] = useState(0);
  return (
    <div key={replays} style={{ display: "grid", gap: 24, width: 560 }}>
      <div>
        <Button variant="quiet" onClick={() => setReplays(replays + 1)}>
          Replay the pulse
        </Button>
      </div>
      <BandRow
        band={{
          summary: {
            freshness: { readAt: [Date.now()], outcome: "fetched" },
            healthy: "In sync",
            counts: [{ word: "Behind", count: 2, family: "attention" }],
          },
          facts: [],
          labelsBelowRem: 0,
          countsBelowRem: 0,
          writing: true,
        }}
      >
        {null}
      </BandRow>
      <div style={{ display: "flex", gap: 16 }}>
        <StatusBadge reading={reading("Behind", "attention")} busy={true} />
        <StatusBadge reading={reading("Up to date", "good")} busy={true} />
        <StatusBadge reading={reading("Failed", "failed")} busy={true} />
      </div>
    </div>
  );
}

export const WritePulse: Story = {
  render: () => <WritePulseReference />,
  parameters: {
    docs: {
      description: {
        story:
          "1400 ms per ring, three rings, ease-out. While a write runs on a row, its status dot sends out a ring from 1 to 3 times its size, fading from 0.7 to 0; band 2's dot does the same while any write on the screen runs. After three rings the dot stands still while the spinner in ⋮ keeps turning. Press Replay to ring again.",
      },
    },
  },
};
