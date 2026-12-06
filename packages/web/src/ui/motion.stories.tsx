import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ActionsMenu } from "./actions-menu";
import { BandRow } from "./band";
import { Button } from "./button";
import { DetailPane, DetailPaneSlot } from "./detail-pane";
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

function CountRollReference() {
  const [behind, setBehind] = useState(4);
  return (
    <div style={{ display: "grid", gap: 24, width: 560 }}>
      <BandRow
        band={{
          summary: {
            freshness: { readAt: [Date.now()], outcome: "fetched" },
            healthy: "In sync",
            counts: [
              { word: "Unknown", count: 2, family: "failed" },
              { word: "Behind", count: behind, family: "attention" },
            ],
          },
          facts: [],
          labelsBelowRem: 0,
          countsBelowRem: 0,
        }}
      >
        {null}
      </BandRow>
      <div>
        <Button
          variant="quiet"
          onClick={() => setBehind(behind === 0 ? 4 : behind - 1)}
        >
          Update one target
        </Button>
      </div>
    </div>
  );
}

export const CountRoll: Story = {
  render: () => <CountRollReference />,
  parameters: {
    docs: {
      description: {
        story:
          "260 ms. Press Update one target: the Behind count rolls, the old figure leaves upward and the new one enters from below. A count that appears or leaves, and the first render, do not roll.",
      },
    },
  },
};

function PaneEnterReference() {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ display: "grid", gap: 24, width: 560 }}>
      <div>
        <Button variant="quiet" onClick={() => setOpen(true)}>
          Open the pane
        </Button>
      </div>
      <div style={{ display: "flex", height: 320 }}>
        <div style={{ flex: 1 }} />
        <DetailPaneSlot open={open}>
          {open ? (
            <DetailPane
              title="diagnose"
              activeKey="diagnose"
              onClose={() => setOpen(false)}
              getTriggerElement={() => null}
              initialFocus={null}
              facts={[{ label: "Type", value: "Skill" }]}
              paragraph={["Loop for hard bugs and slow paths."]}
            />
          ) : null}
        </DetailPaneSlot>
      </div>
    </div>
  );
}

export const PaneEnter: Story = {
  render: () => <PaneEnterReference />,
  parameters: {
    docs: {
      description: {
        story:
          "220 ms in, 140 ms out. Close the pane, then press Open the pane: it slides in 14px from the right while it fades in, and slides out 8px while it fades out.",
      },
    },
  },
};
