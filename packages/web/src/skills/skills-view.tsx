import type {
  CategoryList,
  InventorySkill,
  WaitingChange,
} from "@maestro/core";
import { Table2, Tag } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { categoryView } from "../categories/category-view";
import { SetCategoryBarAction } from "../categories/set-category-bar-action";
import { usePaneCategory } from "../categories/use-pane-category";
import {
  type CloneReading,
  deleteItem,
  inClone,
} from "../inventory/clone-reading";
import {
  type DeploymentTarget,
  rollUpDeployment,
} from "../inventory/deployed-rollup";
import { inventoryIconFor } from "../inventory/inventory-views";
import {
  type SkillDeployment,
  skillDeployments,
  skillReadAge,
} from "../inventory/skill-deployments";
import {
  INVENTORY_STATUS_WORDS,
  SKILL_CHIPS,
  skillState,
  skillStatus,
  UP_TO_DATE,
} from "../inventory/skill-status";
import { deletionWaits } from "../inventory/waiting-change-copy";
import { worstFirst } from "../inventory/worst-first";
import type { RegisteredRepo } from "../registry/use-registry";
import type { ActionsMenuItem } from "../ui/actions-menu";
import {
  NOT_RELEASED_YET,
  ORIGIN_FACT,
  originName,
  RELEASE_FACT,
  UNKNOWN_FACT_VALUE,
} from "../ui/band-copy";
import {
  hiddenStagedCount,
  setStagedMany,
  toggleStaged,
} from "../ui/bulk-selection";
import { Button } from "../ui/button";
import {
  DELETE_SKILL,
  DEPLOY_SKILL,
  OPEN_HARNESS,
  rereadLabel,
  SET_CATEGORY,
  UPDATE_TARGET,
  VIEW_DEPLOY_STATE,
} from "../ui/control-labels";
import { placeFocus } from "../ui/focus-origin";
import { type Reading, readFreshness } from "../ui/freshness";
import { GitHubMark } from "../ui/github-mark-link";
import { Icon } from "../ui/icon";
import { searchRows, shownRows } from "../ui/search-rows";
import { SelectionBar } from "../ui/selection-bar";
import { TableScreen, type TableScreenOutcome } from "../ui/table-screen";
import { useNow } from "../ui/use-now";
import { type ReadFailure, useTableScreen } from "../ui/use-table-screen";
import { useViewOptions } from "../ui/use-view-options";
import type { WriteResult } from "../ui/use-write-action";
import { BulkDeployAction } from "./bulk-deploy-action";
import { bulkRemoveTargets } from "./bulk-remove-targets";
import { SkillDetailPane } from "./skill-detail-pane";
import { type PaneDialog, SkillPaneDialog } from "./skill-pane-dialogs";
import {
  COUNTS_BELOW_REM,
  type HarnessFacts,
  LABELS_BELOW_REM,
  ORIGIN_DROP,
  RELEASED_DROP,
  SEARCH_ICON_BELOW_REM,
  SKILLS_DROP,
} from "./skills-band";
import {
  DISPLAY_OPTIONS,
  type RowAction,
  type SkillRow,
  skillsColumns,
} from "./skills-columns";
import {
  NO_FILTER_MATCH,
  NO_RELEASED_SKILLS,
  NO_SEARCH_MATCH,
  REMOVE_FROM_TARGET,
  removeFromAllLabel,
  SEARCH_LABEL,
  SELECT_ALL_SKILLS,
  SELECT_SKILLS,
  SKILLS_FACT,
  selectSkillLabel,
  skillsFactValue,
} from "./skills-copy";

// Presentational; the container supplies the reads (#992, #1040).

// The row's ⋮ and the pane's foot open the same dialog per action (#1065).
const rowDialog = (
  action: RowAction,
  name: string,
  clone: CloneReading,
): PaneDialog | null => {
  switch (action) {
    case "deploy":
      return { kind: "deploy" };
    // Set category opens its menu above the pane's foot, not a dialog.
    case "category":
      return null;
    case "remove":
      return { kind: "remove-all" };
    case "delete": {
      // Offered only once the clone's read holds the folder.
      const folder = inClone(clone, name);
      return folder === null
        ? null
        : { kind: "delete", path: folder.path, localOnly: folder.localOnly };
    }
  }
};

export function SkillsView({
  primitives,
  repos,
  registryReady,
  targets,
  harness,
  reads,
  failure,
  reading,
  onReread,
  arrival,
  onOpenHarness,
  onShowTarget,
  clone,
  waiting,
  onDeleted,
  assignments,
  categoryNames,
}: {
  /** Undefined until the Inventory has been read once. */
  primitives: InventorySkill[] | undefined;
  /** Each item's category; undefined while unread, which leaves Set category out. */
  assignments: CategoryList["assignments"] | undefined;
  /** The category list's names in order; undefined while unread. */
  categoryNames: readonly string[] | undefined;
  repos: RegisteredRepo[];
  registryReady: boolean;
  // Every deploy target, for the per-row status and reach (#272). Empty until
  // reads resolve — the roll-up treats that as unconfirmed.
  targets: DeploymentTarget[];
  /** The connected Harness: undefined until read, null where its read failed. */
  harness: HarnessFacts | null | undefined;
  /** Every reading the skills and their Status rest on: the skills read and each target read. */
  reads: readonly Reading[];
  /** A failed read; the previous rows stay under it. */
  failure: ReadFailure | null;
  /** A read is running, shown or not. */
  reading: boolean;
  onReread: () => void;
  /** The outcome of the step that led here, as a failed copy at the Connect gate; null for none. */
  arrival: TableScreenOutcome | null;
  // Supplied by the container, so this component stays routerless and storyable.
  onOpenHarness?: () => void;
  /** Opens a target's row on Deploy-state; absent where no router is. */
  onShowTarget?: (rowId: string) => void;
  /** Gates Delete skill on each row. */
  clone: CloneReading;
  waiting: ReadonlyMap<string, WaitingChange>;
  /** Step 1 of a deletion landed; the next step is on the Harness view. */
  onDeleted: (skill: string, written: WriteResult) => void;
}) {
  const screen = useTableScreen({
    name: "Skills",
    reading,
    settled: primitives !== undefined,
    failure,
    readFailed: failure !== null,
    summary: null,
    onReread,
  });
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<PaneDialog | null>(null);
  const category = usePaneCategory({
    type: "skill",
    assignments,
    reread: rereadLabel(screen.name),
  });
  const { setOpen: setCategoryOpen } = category;
  // Apart from the open row, so inspecting and staging never toggle each other.
  const [staged, setStaged] = useState<ReadonlySet<string>>(new Set());

  // Opening a row any other way drops a menu item's dialog.
  const state = {
    ...screen,
    open: (name: string | null) => {
      setDialog(null);
      setCategoryOpen(false);
      screen.open(name);
    },
  };
  const openFromMenu = useCallback(
    (name: string, action: RowAction) => {
      screen.open(name);
      setCategoryOpen(action === "category");
      setDialog(rowDialog(action, name, clone));
    },
    [screen.open, clone, setCategoryOpen],
  );
  const listHeading = useRef<HTMLHeadingElement>(null);

  const now = useNow();
  const all = primitives ?? [];
  const rows: SkillRow[] = all.map((primitive) => {
    const rollup = rollUpDeployment(primitive.name, targets);
    const status = skillStatus(rollup);
    const deployments = worstFirst(skillDeployments(primitive.name, targets));
    const state = skillState(rollup, deployments, harness?.latestRelease);
    const removable = bulkRemoveTargets(primitive.name, targets).length;
    const deployItem = { action: "deploy" as const, label: DEPLOY_SKILL };
    const categoryItems = category.offered
      ? [{ action: "category" as const, label: SET_CATEGORY }]
      : [];
    return {
      ...primitive,
      status,
      targets: status === null ? null : rollup.targetCount,
      deployments,
      state,
      unreadable: Boolean(rollup.unreadable),
      readAge: skillReadAge(primitive.name, targets, now),
      waiting: waiting.get(primitive.name) ?? null,
      category: category.categoryOf(primitive.name),
      // The pane's foot holds these same items (#1065). The removal is offered only
      // from two targets, or it would repeat a target row's own (#422). It counts
      // what the removal covers: global is one target, whatever its tools (#1436).
      actions: [
        ...(deletionWaits(waiting.get(primitive.name))
          ? [...categoryItems, deployItem]
          : [deployItem, ...categoryItems]),
        ...(removable >= 2
          ? [
              {
                action: "remove" as const,
                label: removeFromAllLabel(removable),
                danger: true,
              },
            ]
          : []),
        ...deleteItem(clone, primitive.name, DELETE_SKILL),
      ],
    };
  });

  const view = useViewOptions(rows, {
    ...categoryView({
      names: categoryNames,
      of: (row) => row.category,
      rows,
    }),
    status: {
      words: INVENTORY_STATUS_WORDS,
      of: (row) => row.status?.word ?? null,
    },
    columns: DISPLAY_OPTIONS,
  });

  const columns = useMemo(
    () =>
      skillsColumns({
        onAction: (row, action) => openFromMenu(row.name, action),
      }),
    [openFromMenu],
  );

  const search = searchRows(rows, query);
  const shownNames = shownRows(rows, search, (row) => view.shown(row)).map(
    (row) => row.name,
  );
  const latestRelease = harness?.latestRelease;

  const targetItems = (deployment: SkillDeployment): ActionsMenuItem[] => {
    const { rowId } = deployment;
    return [
      ...(deployment.updatable
        ? [
            {
              label: UPDATE_TARGET,
              onSelect: () => setDialog({ kind: "update", deployment }),
            },
          ]
        : []),
      ...(onShowTarget === undefined || rowId === null
        ? []
        : [
            {
              label: VIEW_DEPLOY_STATE,
              onSelect: () => onShowTarget(rowId),
            },
          ]),
      {
        label: REMOVE_FROM_TARGET,
        danger: true,
        onSelect: () => setDialog({ kind: "remove", deployment }),
      },
    ];
  };

  return (
    <TableScreen
      state={state}
      band={{
        facts: [
          ...(harness === undefined
            ? []
            : [
                {
                  label: ORIGIN_FACT,
                  icon: <GitHubMark />,
                  value:
                    harness === null
                      ? UNKNOWN_FACT_VALUE
                      : originName(harness.origin),
                  github: harness?.github,
                  machine: harness !== null,
                  drop: ORIGIN_DROP,
                },
                {
                  label: RELEASE_FACT,
                  icon: <Icon of={Tag} />,
                  value:
                    harness === null
                      ? UNKNOWN_FACT_VALUE
                      : (harness.latestRelease ?? NOT_RELEASED_YET),
                  machine: harness?.latestRelease != null,
                  drop: RELEASED_DROP,
                },
              ]),
          ...(primitives === undefined
            ? []
            : [
                {
                  label: SKILLS_FACT,
                  icon: inventoryIconFor("skill"),
                  value: skillsFactValue(shownNames.length, all.length),
                  machine: false,
                  drop: SKILLS_DROP,
                },
              ]),
        ],
        summary: {
          freshness: readFreshness(reads),
          healthy: UP_TO_DATE.word,
          counts: view.statusCounts(SKILL_CHIPS),
        },
        search: {
          label: SEARCH_LABEL,
          value: query,
          onChange: setQuery,
          iconBelowRem: SEARCH_ICON_BELOW_REM,
        },
        labelsBelowRem: LABELS_BELOW_REM,
        countsBelowRem: COUNTS_BELOW_REM,
        writing: false,
      }}
      outcome={arrival}
      rereading={screen.reading}
      firstReadRows={24}
      rows={rows}
      columns={columns}
      rowId={(row) => row.name}
      search={search}
      view={view}
      noMatch={view.filterCount > 0 ? NO_FILTER_MATCH : NO_SEARCH_MATCH}
      empty={{
        ...NO_RELEASED_SKILLS,
        icon: <Icon of={Table2} />,
        action:
          onOpenHarness === undefined ? undefined : (
            <Button variant="quiet" onClick={onOpenHarness}>
              {OPEN_HARNESS}
            </Button>
          ),
      }}
      selection={{
        label: SELECT_SKILLS,
        allLabel: SELECT_ALL_SKILLS,
        rowLabel: (row) => selectSkillLabel(row.name),
        selected: staged,
        onToggle: (row) =>
          setStaged((current) => toggleStaged(current, row.name)),
        onSetSelected: (many, select) =>
          setStaged((current) =>
            setStagedMany(
              current,
              many.map((row) => row.name),
              select,
            ),
          ),
      }}
      // Rises with the first choice and leaves with the last (#992).
      selectionBar={
        staged.size > 0 ? (
          <SelectionBar
            count={staged.size}
            hiddenCount={hiddenStagedCount(staged, shownNames)}
            onClear={() => setStaged(new Set())}
          >
            <BulkDeployAction
              stagedNames={[...staged]}
              repos={repos}
              registryReady={registryReady}
              onSelectionSpent={() => setStaged(new Set())}
            />
            {assignments === undefined ? null : (
              <SetCategoryBarAction
                type="skill"
                names={[...staged]}
                reread={rereadLabel(screen.name)}
                onSelectionSpent={() => setStaged(new Set())}
              />
            )}
          </SelectionBar>
        ) : null
      }
      pane={(row, frame) => {
        const rollup = rollUpDeployment(row.name, targets);
        return (
          <>
            <SkillDetailPane
              primitive={row}
              waiting={row.waiting}
              rollup={rollup}
              state={row.state}
              latestRelease={latestRelease}
              deployments={row.deployments}
              listHeadingRef={listHeading}
              {...frame}
              // A dialog the row's ⋮ opened holds focus itself.
              initialFocus={
                dialog === null && !category.open ? undefined : null
              }
              targetItems={targetItems}
              selectionActive={staged.size > 0}
              category={row.category}
              footItems={row.actions.map((item) =>
                item.action === "category"
                  ? category.footItem(item.label)
                  : {
                      label: item.label,
                      danger: item.danger,
                      disabled: item.disabled,
                      onSelect: () => {
                        setCategoryOpen(false);
                        setDialog(rowDialog(item.action, row.name, clone));
                      },
                    },
              )}
              footMenu={category.footMenu(row.name)}
            />
            {dialog === null ? null : (
              <SkillPaneDialog
                // Keyed by skill: a refusal from the previous skill can never
                // carry over and overwrite the next one (#66).
                key={row.name}
                dialog={dialog}
                skillName={row.name}
                repos={repos}
                registryReady={registryReady}
                removable={bulkRemoveTargets(row.name, targets)}
                onClose={() => setDialog(null)}
                // The row that opened it is gone, so focus goes to its list.
                onRemoved={() => {
                  setDialog(null);
                  requestAnimationFrame(() => placeFocus(listHeading.current));
                }}
                onDeleted={(written) => onDeleted(row.name, written)}
              />
            )}
          </>
        );
      }}
    />
  );
}
