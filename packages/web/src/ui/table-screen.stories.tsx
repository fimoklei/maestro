import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderGit2 } from "lucide-react";
import { MemoryRouter } from "react-router";
import { Button } from "./button";
import { createDataTableColumns } from "./data-table";
import { StatusBadge } from "./status-badge";
import { reading, type StatusReading } from "./status-reading";
import { TableScreen } from "./table-screen";
import { useTableScreen } from "./use-table-screen";
import { useViewOptions } from "./use-view-options";

type Repo = { path: string; status: StatusReading };

const columns = createDataTableColumns<Repo>((helper) => [
  helper.accessor("path", { header: "Folder path" }),
  helper.accessor("status", {
    header: "Status",
    cell: ({ row }) => (
      <StatusBadge reading={row.original.status} busy={false} />
    ),
    meta: { className: "w-50" },
  }),
]);

const REPOS: Repo[] = [
  { path: "/home/me/acme-web", status: reading("Ready", "good") },
  { path: "/home/me/old-site", status: reading("Folder missing", "failed") },
];

function Screen({
  rows,
  failed,
  withView = false,
}: {
  rows: Repo[];
  failed: boolean;
  withView?: boolean;
}) {
  const state = useTableScreen({
    name: "Repositories",
    reading: false,
    settled: !failed,
    failure: failed
      ? {
          level: "error",
          label: "Couldn't read registered repositories",
          message:
            "Select Re-read Repositories to read the registered repositories again.",
        }
      : null,
    readFailed: failed,
    summary: null,
    onReread: () => {},
  });
  const view = useViewOptions(rows, {
    oneOf: [
      {
        label: "Kind",
        param: "kind",
        options: [],
        of: () => "",
        initial: "all",
      },
    ],
    status: {
      words: ["Folder missing", "Ready"],
      of: (row) => row.status.word,
    },
    groupings: [],
    defaultGrouping: "none",
    columns: [{ value: "status", label: "Status" }],
  });
  return (
    <div style={{ height: 480 }}>
      <TableScreen
        search={null}
        state={state}
        action={<Button variant="primary">Register repository</Button>}
        rereading={false}
        firstReadRows={8}
        rows={rows}
        columns={columns}
        rowId={(row) => row.path}
        view={withView ? view : undefined}
        band={
          withView
            ? {
                facts: [],
                summary: {
                  freshness: {
                    readAt: [Date.now() - 4 * 60_000],
                    outcome: "fetched",
                  },
                  healthy: "Ready",
                  counts: [],
                },
                labelsBelowRem: 0,
                countsBelowRem: 0,
                writing: false,
              }
            : undefined
        }
        empty={{
          title: "No repositories yet",
          description: "Register a Git repository to deploy skills.",
          icon: <FolderGit2 strokeWidth={1.5} className="size-4" />,
          action: <Button>Register repository</Button>,
        }}
      />
    </div>
  );
}

const meta = {
  title: "Core/TableScreen",
  component: Screen,
  args: { rows: REPOS, failed: false },
  decorators: [
    (Story) => (
      <MemoryRouter useTransitions={false}>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof Screen>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Rows: Story = {};

export const Empty: Story = { args: { rows: [] } };

export const FailedRead: Story = { args: { failed: true } };

export const WithViewOptions: Story = { args: { withView: true } };
