import type { InventorySkill, WaitingChange } from "@maestro/core";
import {
  CATEGORY_COLUMN,
  CATEGORY_COLUMN_META,
} from "../categories/category-view";
import type { SkillDeployment } from "../inventory/skill-deployments";
import { inventoryRank, type SkillState } from "../inventory/skill-status";
import { createDataTableColumns } from "../ui/data-table";
import { NoValue } from "../ui/no-value";
import { RowMenu } from "../ui/row-menu";
import { ACTIONS_COLUMN_ID } from "../ui/row-menu-control";
import { ACTIONS_COLUMN_LABEL, rowActionsLabel } from "../ui/row-menu-copy";
import { StatusBadge } from "../ui/status-badge";
import { STATUS_COLUMN_WIDTH, type StatusReading } from "../ui/status-reading";
import { StatusSkeleton } from "../ui/status-skeleton";
import { reachCardContent } from "./reach-card-content";

export type RowAction = "deploy" | "category" | "remove" | "delete";

// The Skills table's columns, and the columns Display can switch off.
export type SkillRow = InventorySkill & {
  status: StatusReading | null;
  // Null while the status is unconfirmed, so a partial reach never shows.
  targets: number | null;
  /** What the hover card expands the Status and Targets cells into. */
  deployments: SkillDeployment[];
  state: SkillState | null;
  unreadable: boolean;
  /** Null for none; undefined while the categories are unread. */
  category: string | null | undefined;
  /** The hover card's footer; null where no target was compared. */
  readAge: string | null;
  waiting: WaitingChange | null;
  /** The ⋮ menu's items, in order. */
  actions: {
    action: RowAction;
    label: string;
    danger?: boolean;
    disabled?: boolean;
  }[];
};

// The Status and Targets cells open the same card. The keyboard's row opens
// the first shown keyboard card, so Status must stay before Targets: then it
// opens the Status cell's, and the Targets cell's only while Display hides
// Status.
const reachCard = {
  keyboard: true,
  content: reachCardContent,
};

export const skillsColumns = ({
  onAction,
}: {
  onAction: (row: SkillRow, action: RowAction) => void;
}) =>
  createDataTableColumns<SkillRow>((helper) => [
    {
      ...helper.accessor("name", { header: "Name" }),
      name: (row) => row.name,
    },
    {
      ...helper.accessor("status", {
        header: "Status",
        cell: ({ row }) => {
          const status = row.original.status;
          return status === null ? (
            <StatusSkeleton />
          ) : (
            <StatusBadge reading={status} busy={false} />
          );
        },
        sortFn: (a, b) =>
          inventoryRank(a.original.status) - inventoryRank(b.original.status),
        meta: { width: STATUS_COLUMN_WIDTH },
      }),
      card: reachCard,
      status: (row) => row.status,
    },
    helper.accessor("description", {
      header: "Description",
      // Drops out first on a narrow window (#992).
      meta: { className: "text-gray-11", width: 128, priority: 1 },
    }),
    helper.accessor((row) => row.category ?? "", {
      id: CATEGORY_COLUMN.value,
      header: CATEGORY_COLUMN.label,
      meta: CATEGORY_COLUMN_META,
    }),
    {
      ...helper.accessor("targets", {
        header: "Targets",
        cell: ({ row }) => {
          const targets = row.original.targets;
          return targets === null ? null : targets === 0 ? (
            <NoValue />
          ) : (
            targets
          );
        },
        sortFn: (a, b) =>
          (a.original.targets ?? -1) - (b.original.targets ?? -1),
        meta: {
          className: "tabular-nums text-gray-12",
          width: 18,
          priority: 3,
          align: "end",
        },
      }),
      card: reachCard,
    },
    helper.display({
      id: ACTIONS_COLUMN_ID,
      header: () => <span className="sr-only">{ACTIONS_COLUMN_LABEL}</span>,
      cell: ({ row }) => (
        <RowMenu
          label={rowActionsLabel(row.original.name)}
          // Each opens the pane, which takes focus.
          items={row.original.actions.map(({ action, ...item }) => ({
            ...item,
            movesFocus: true,
            onSelect: () => onAction(row.original, action),
          }))}
          tabStop={false}
          busy={false}
        />
      ),
      meta: { width: 10 },
    }),
  ]);

export const DISPLAY_OPTIONS = [
  { value: "status", label: "Status" },
  { value: "description", label: "Description" },
  CATEGORY_COLUMN,
  { value: "targets", label: "Targets" },
];
