import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ActionsMenu } from "./actions-menu";
import { Button } from "./button";
import { SelectionBar } from "./selection-bar";
import { showSuccess, ToastHost } from "./toast";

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

function ToastInReference() {
  return (
    <div style={{ height: 240 }}>
      <Button
        variant="quiet"
        onClick={() => showSuccess("Removed grilling v1.4.0 from maestro")}
      >
        Show a toast
      </Button>
      <ToastHost />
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

export const ToastIn: Story = {
  render: () => <ToastInReference />,
  parameters: {
    docs: {
      description: {
        story:
          "240 ms in, 170 ms out. Press Show a toast: it rises 8px while it fades in, and falls back 8px while it fades out after five seconds. ToastHost in toast.tsx marks the toaster, and motion.css sets this motion over sonner's own 400 ms slide.",
      },
    },
  },
};
