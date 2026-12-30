import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderGit2 } from "lucide-react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { ConnectSuccessView } from "../connect-gate/connect-success-view";
import { HarnessMenuButton } from "../shell/harness-menu-button";
import { ActionsMenu } from "./actions-menu";
import { BandRow } from "./band";
import { Button } from "./button";
import { Card } from "./card";
import { createDataTableColumns, DataTable } from "./data-table";
import { DetailPane, DetailPaneSlot } from "./detail-pane";
import { Dialog } from "./dialog";
import { NavItem } from "./nav-item";
import { Notice, type NoticeContent } from "./notice";
import { machine, phrase } from "./phrase";
import { Report } from "./report";
import { RowMenu } from "./row-menu";
import { SegmentedControl } from "./segmented-control";
import { Select } from "./select";
import { SelectionBar } from "./selection-bar";
import { StatusBadge } from "./status-badge";
import { reading, type StatusReading } from "./status-reading";
import { TableScreen } from "./table-screen";
import { showSuccess, ToastHost } from "./toast";
import { Tooltip } from "./tooltip";
import { useTableScreen } from "./use-table-screen";

const THEMES = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function FloatInReference() {
  const [replays, setReplays] = useState(0);
  const [theme, setTheme] = useState("system");
  return (
    <div style={{ display: "grid", gap: 24, width: 560 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span id="float-in-theme">Interface theme</span>
          <Select
            labelledBy="float-in-theme"
            value={theme}
            options={THEMES}
            disabled={false}
            onValueChange={setTheme}
          />
        </span>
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
        sorting={{ state: [], onChange: () => {} }}
        marked={() => null}
        key={replays}
        label="Skills table"
        columns={SKILL_COLUMNS}
        data={SKILLS}
        getRowId={(row) => row.name}
        arriving
        settled={null}
      />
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
          "150 ms in, 120 ms out. Open the ⋯ menu or the Interface theme select: it fades in, moves 4px away from its control and grows from 97%, and leaves the same way. Press Replay: the selection bar rises 4px.",
      },
    },
  },
};

function TooltipFloatInReference() {
  return (
    <div style={{ display: "flex", gap: 8, height: 120 }}>
      <Tooltip label="Re-read Skills">
        <Button variant="quiet">Re-read</Button>
      </Tooltip>
      <Tooltip label="Filter">
        <Button variant="quiet">Filter</Button>
      </Tooltip>
      <Tooltip label="Display">
        <Button variant="quiet">Display</Button>
      </Tooltip>
    </div>
  );
}

export const TooltipFloatIn: Story = {
  render: () => <TooltipFloatInReference />,
  parameters: {
    docs: {
      description: {
        story:
          "150 ms in, 120 ms out. Point at a button, or Tab onto it: its tooltip fades in, moves 4px down from the button and grows from 97%, and leaves the same way.",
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
          writing: false,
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

type SettlingTarget = { name: string; status: StatusReading };

const SETTLING_COLUMNS = createDataTableColumns<SettlingTarget>((helper) => [
  {
    ...helper.accessor("name", { header: "Target" }),
    name: (row) => row.name,
  },
  {
    ...helper.accessor("status", {
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge reading={row.original.status} busy={false} />
      ),
    }),
    status: (row) => row.status,
  },
]);

const BEFORE: SettlingTarget[] = [
  { name: "acme-web", status: reading("Behind", "attention") },
  { name: "acme-api", status: reading("Behind", "attention") },
  { name: "Global", status: reading("Not deployed", "neutral") },
];

const AFTER: SettlingTarget[] = [
  { name: "acme-web", status: reading("Up to date", "good") },
  { name: "acme-api", status: reading("Update failed", "failed") },
  { name: "Global", status: reading("Not deployed", "neutral") },
  { name: "acme-docs", status: reading("Up to date", "good") },
];

function RowSettleReference() {
  const [cue, setCue] = useState(0);
  return (
    <div style={{ display: "grid", gap: 24, width: 560 }}>
      <div>
        <Button variant="quiet" onClick={() => setCue(cue + 1)}>
          Land the write
        </Button>
      </div>
      <DataTable
        sorting={{ state: [], onChange: () => {} }}
        marked={() => null}
        label="Targets table"
        columns={SETTLING_COLUMNS}
        data={cue % 2 === 1 ? AFTER : BEFORE}
        getRowId={(row) => row.name}
        arriving={false}
        settled={
          cue === 0
            ? null
            : { rows: ["acme-web", "acme-api", "Global", "acme-docs"], cue }
        }
      />
    </div>
  );
}

export const RowSettle: Story = {
  render: () => <RowSettleReference />,
  parameters: {
    docs: {
      description: {
        story:
          "Word 140 ms each way, dot 300 ms, glow 1600 ms ease-out. Press Land the write: every touched row settles at once, acme-web glows green, acme-api red, acme-docs, a row the write added, glows green as it appears, and Global, a Neutral reading, swaps without a glow. The status word dips by opacity, not colour.",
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

function EmptyScreen() {
  const [busy, setBusy] = useState(true);
  const state = useTableScreen({
    name: "Repositories",
    reading: busy,
    settled: !busy,
    failure: null,
    readFailed: false,
    summary: null,
    onReread: () => setBusy(true),
  });
  return (
    <div style={{ display: "grid", gap: 24 }}>
      <div>
        <Button variant="quiet" onClick={() => setBusy(false)}>
          Land the read
        </Button>
      </div>
      <div style={{ height: 360 }}>
        <TableScreen
          search={null}
          state={state}
          action={<Button variant="primary">Register repository</Button>}
          rereading={busy}
          firstReadRows={4}
          rows={[]}
          columns={SKILL_COLUMNS}
          rowId={(row) => row.name}
          empty={{
            title: "No repositories yet",
            description: "Register a Git repository to deploy skills.",
            icon: <FolderGit2 strokeWidth={1.5} className="size-4" />,
            action: <Button>Register repository</Button>,
          }}
        />
      </div>
    </div>
  );
}

function EmptyArriveReference() {
  const [replays, setReplays] = useState(0);
  return (
    <MemoryRouter useTransitions={false}>
      <div style={{ display: "grid", gap: 24, width: 720 }}>
        <div>
          <Button variant="quiet" onClick={() => setReplays(replays + 1)}>
            Replay the first read
          </Button>
        </div>
        <EmptyScreen key={replays} />
      </div>
    </MemoryRouter>
  );
}

export const EmptyStateArrive: Story = {
  render: () => <EmptyArriveReference />,
  parameters: {
    docs: {
      description: {
        story:
          "240 ms, as one element. The skeleton shows after 1.3 s; press Land the read: the empty state that replaces it fades in and rises 4px. Press Re-read Repositories, then Land the read: it arrives again. Replay the first read starts over.",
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

const TYPES = [
  { value: "all", label: "all" },
  { value: "skill", label: "skills" },
  { value: "hook", label: "hooks" },
] as const;

function PressReference() {
  const [active, setActive] = useState("Skills");
  const [theme, setTheme] = useState("system");
  const [type, setType] = useState<(typeof TYPES)[number]["value"]>("all");
  const [behindOnly, setBehindOnly] = useState(false);
  return (
    <div style={{ display: "grid", gap: 24, width: 320 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <Button>Deploy</Button>
        <Button variant="quiet">Copy ref</Button>
        <Button blocked>Blocked</Button>
      </div>
      <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span id="press-theme">Interface theme</span>
        <Select
          labelledBy="press-theme"
          value={theme}
          options={THEMES}
          disabled={false}
          onValueChange={setTheme}
        />
      </span>
      <div style={{ display: "grid", gap: 2 }}>
        {["Skills", "Prompts", "Deploy-state"].map((label) => (
          <NavItem
            key={label}
            label={label}
            active={label === active}
            onClick={() => setActive(label)}
          />
        ))}
      </div>
      <HarnessMenuButton
        path="/home/me/harness"
        label="…/me/harness"
        meta={phrase`${machine("v1.4.0")}`}
        signal={null}
        onSettings={() => {}}
      />
      <div
        className="group/row"
        data-active
        style={{ display: "flex", gap: 8 }}
      >
        <RowMenu
          label="Actions for be-ambitious"
          items={[
            { label: "Update target", onSelect: () => {}, movesFocus: false },
          ]}
          tabStop
          busy={false}
        />
        <RowMenu
          label="Actions for drawio"
          items={[
            { label: "Update target", onSelect: () => {}, movesFocus: false },
          ]}
          tabStop
          busy
        />
      </div>
      <BandRow
        band={{
          summary: {
            freshness: { readAt: [Date.now()], outcome: "fetched" },
            healthy: "In sync",
            counts: [
              {
                word: "Behind",
                count: 3,
                family: "attention",
                filter: {
                  pressed: behindOnly,
                  onToggle: () => setBehindOnly(!behindOnly),
                },
              },
            ],
          },
          facts: [],
          writing: false,
        }}
      >
        {null}
      </BandRow>
      <SegmentedControl
        label="Filter by type"
        segments={TYPES}
        value={type}
        onChange={setType}
      />
    </div>
  );
}

function DialogEnterReference() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button variant="quiet" onClick={() => setOpen(true)}>
        Open the dialog
      </Button>
      {open ? (
        <Dialog
          title="Restore research"
          version={null}
          announce={false}
          phase="idle"
          action={{
            label: "Restore skill",
            verb: "restore",
            tone: "primary",
            unavailable: null,
            onRun: () => setOpen(false),
          }}
          failure={null}
          description={null}
          fieldsChanged={false}
          onClose={() => setOpen(false)}
          band={null}
          below={null}
        >
          <input
            aria-label="Name"
            placeholder="research"
            className="placeholder:text-gray-11"
          />
        </Dialog>
      ) : null}
    </div>
  );
}

export const DialogEnter: Story = {
  render: () => <DialogEnterReference />,
  parameters: {
    docs: {
      description: {
        story:
          "200 ms with the enter easing. Press Open the dialog: the backdrop fades in and the panel fades in and grows from 97% at its centre, while the Name field already holds focus. Cancel closes it at once.",
      },
    },
  },
};

const NOTICES = {
  refusal: {
    level: "error",
    label: "Repository not found",
    message: "Check the URL, then select Connect Harness again.",
  },
  warning: {
    level: "warning",
    label: "Deploy incomplete",
    message: "Some deployed skills are missing from the target.",
  },
  success: {
    level: "success",
    label: "Release published",
    message: "Maestro tagged v1.3.0 and re-read Inventory.",
  },
} as const satisfies Record<string, NoticeContent>;

function NoticeInReference() {
  const [shown, setShown] = useState<keyof typeof NOTICES | null>(null);
  const [reported, setReported] = useState(false);
  return (
    <div style={{ display: "grid", gap: 24, width: 560 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="quiet" onClick={() => setShown("refusal")}>
          Refuse the action
        </Button>
        <Button variant="quiet" onClick={() => setShown("warning")}>
          Warn about the action
        </Button>
        <Button variant="quiet" onClick={() => setShown("success")}>
          Let the action succeed
        </Button>
        <Button variant="quiet" onClick={() => setReported(true)}>
          End a run with a failed item
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            setShown(null);
            setReported(false);
          }}
        >
          Clear
        </Button>
      </div>
      <Notice trigger="load" notice={NOTICES.warning} />
      <Notice
        trigger="user-action"
        notice={shown === null ? null : NOTICES[shown]}
      />
      {reported ? (
        <Report
          bar={null}
          lead={null}
          stoppedHalfway={false}
          groups={[
            {
              tone: "failed",
              label: "Failed",
              landed: false,
              rows: [
                {
                  name: "research",
                  problem: {
                    tone: "failed",
                    label: "Skill folder in the way",
                    message: "Rename the folder, then deploy again.",
                  },
                },
              ],
            },
            {
              tone: "good",
              label: "Deployed",
              landed: true,
              rows: [{ name: "tdd" }],
            },
          ]}
        />
      ) : null}
    </div>
  );
}

export const NoticeIn: Story = {
  render: () => <NoticeInReference />,
  parameters: {
    docs: {
      description: {
        story:
          "150 ms with the enter easing. Press Refuse the action or Warn about the action: the lower notice fades in and moves 4px down into place, once. End a run with a failed item: the failed row's notice moves in, its name and group stay still. The upper notice shows on load and stays still, a success notice shows at once, and Clear takes a notice away at once.",
      },
    },
  },
};

function ConnectLandReference() {
  const [arrivals, setArrivals] = useState(0);
  const [checked, setChecked] = useState(true);
  return (
    <div style={{ display: "grid", gap: 24, width: 560 }}>
      <div>
        <Button variant="quiet" onClick={() => setArrivals(arrivals + 1)}>
          Reach the connected state
        </Button>
      </div>
      <Card padded>
        {arrivals === 0 ? null : (
          <ConnectSuccessView
            key={arrivals}
            outcome="joined"
            primitiveCount={7}
            inventoryPath="/Users/me/.maestro/harnesses/acme/harness"
            copyOffer={{ checked, onCheckedChange: setChecked }}
            copying={false}
            onContinue={() => {}}
          />
        )}
      </Card>
    </div>
  );
}

export const ConnectLand: Story = {
  render: () => <ConnectLandReference />,
  parameters: {
    docs: {
      description: {
        story:
          "240 ms with the enter easing. Press Reach the connected state: the success notice fades in and rises 8px in 240 ms; the path, the checkbox and the continue button follow as one block, 4px in 180 ms, starting at 60 ms. Both end together, the card stays still, and the continue button holds focus at once.",
      },
    },
  },
};

export const Press: Story = {
  render: () => <PressReference />,
  parameters: {
    docs: {
      description: {
        story:
          "160 ms with the enter easing. Hold a button, a nav item, the select trigger, the Harness menu button, a row's ⋮, the Behind count chip or a segment down: it shrinks to 97% and springs back on release. A blocked button and the busy ⋮ stay still.",
      },
    },
  },
};
