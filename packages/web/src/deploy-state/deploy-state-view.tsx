import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutList, Target } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { driftViewModel } from "../drift/drift-view-model";
import {
  DRIFT_KEY,
  driftQueryOptions,
  useGlobalDrift,
} from "../drift/use-drift";
import { inventoryPathFor } from "../inventory/inventory-views";
import { type DeployTarget, sameTarget } from "../inventory/use-deploy-skill";
import { REGISTRY_KEY, useRegistry } from "../registry/use-registry";
import { SKILLS_FACT } from "../skills/skills-copy";
import { RELEASE_FACT } from "../ui/band-copy";
import { type Freshness, freshnessLine } from "../ui/freshness";
import { Icon } from "../ui/icon";
import { type Copy, plainText } from "../ui/phrase";
import { PhraseText } from "../ui/phrase-text";
import { TableScreen } from "../ui/table-screen";
import { useNow } from "../ui/use-now";
import { useTableScreen } from "../ui/use-table-screen";
import { useViewOptions, type ViewOptions } from "../ui/use-view-options";
import { STATUS_LABEL } from "../ui/view-options-copy";
import {
  deployStateColumns,
  type TargetAction,
  type TargetTableRow,
} from "./deploy-state-columns";
import {
  deployStateNotRead,
  GLOBAL,
  NO_FILTER_MATCH,
  NO_TARGETS,
  REPOSITORIES,
  TARGET_LABEL,
  TARGETS_FACT,
} from "./deploy-state-copy";
import { folderSubRows } from "./folder-sub-rows";
import { ImportLocalEditsAction } from "./import-local-edits-action";
import { editedCopyMark } from "./removal-reading";
import { TargetDetailPane } from "./target-detail-pane";
import { targetLinkItems, targetMenuItems } from "./target-menu";
import { targetPaneActions } from "./target-pane-actions";
import { repoRowId } from "./target-readings";
import {
  emptyGroupLines,
  globalRows,
  repoRow,
  type TargetRow,
} from "./target-rows";
import { IN_SYNC, TARGET_CHIPS, TARGET_STATUS_WORDS } from "./target-status";
import { UpdateTargetAction } from "./update-target-action";
import { DEPLOY_STATE_KEY, deployStateQueryOptions } from "./use-deploy-state";
import type { ListFit, SkillsListBasis } from "./use-deployed-skills-list";
import { globalDeployStateQueryOptions } from "./use-global-deploy-state";
import { useRetryOperation } from "./use-retry-operation";

const KIND_OPTIONS = [
  { value: GLOBAL, label: GLOBAL },
  { value: REPOSITORIES, label: REPOSITORIES },
];
const BY_TARGET = {
  value: "kind",
  label: TARGET_LABEL,
  groups: {
    key: (row: TargetTableRow) => row.group,
    order: [GLOBAL, REPOSITORIES],
  },
};
const COLUMN_OPTIONS = [
  { value: "release", label: RELEASE_FACT },
  { value: "status", label: STATUS_LABEL },
  { value: "skills", label: SKILLS_FACT },
];

// Band 2 widths in rem, tuned in `pnpm smoke`: the labels go first, then the
// counts; the dot and Read never drop.
const LABELS_BELOW_REM = 46;
const COUNTS_BELOW_REM = 42;

export function DeployStateView({
  listFit,
}: {
  /** Whether a pane's Deployed skills fits its scroll area. */
  listFit: ListFit;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const registry = useRegistry();
  // Only these rows re-read on tab return; every other reader of the same
  // queries opts out (#1037).
  const globalDeploy = useQuery({
    ...globalDeployStateQueryOptions(),
    refetchOnWindowFocus: true,
  });
  const globalDrift = useGlobalDrift();
  const repoEntries = registry.data?.repos ?? [];
  const repoPaths = repoEntries.map((repo) => repo.path);
  const repoDeploy = useQueries({
    queries: repoPaths.map((repo) => ({
      ...deployStateQueryOptions(repo),
      refetchOnWindowFocus: true,
    })),
  });
  const repoDrift = useQueries({ queries: repoPaths.map(driftQueryOptions) });
  const location = useLocation();

  const notRead = [
    ...(globalDeploy.isError ? (["global"] as const) : []),
    ...(registry.isError ? (["repos"] as const) : []),
  ];
  const isRead = globalDeploy.isSuccess && registry.isSuccess;
  const screen = useTableScreen({
    name: "Deploy-state",
    // Drift is left out: its apm run is slow, so the rows never wait for it.
    reading:
      registry.isFetching ||
      globalDeploy.isFetching ||
      repoDeploy.some((query) => query.isFetching),
    settled: isRead,
    failure: notRead.length > 0 ? deployStateNotRead(notRead) : null,
    readFailed: notRead.length > 0,
    // Invalidated, not refetched by hand: that also drops drift's 5-minute
    // cache, so a pressed re-read is really fresh.
    onReread: () => {
      queryClient.invalidateQueries({ queryKey: REGISTRY_KEY });
      queryClient.invalidateQueries({ queryKey: DEPLOY_STATE_KEY });
      queryClient.invalidateQueries({ queryKey: DRIFT_KEY });
    },
    openOnArrival:
      (location.state as { openTarget?: string } | null)?.openTarget ?? null,
  });

  const now = useNow();
  // The dialog a menu item asked the pane's foot to open.
  const [intent, setIntent] = useState<{
    dialog: TargetDialog;
    nonce: number;
  } | null>(null);
  // Opening a row any other way drops a menu item's dialog.
  const state = {
    ...screen,
    open: (id: string | null) => {
      setIntent(null);
      screen.open(id);
    },
  };
  const openFromMenu = useCallback(
    (id: string, dialog: TargetDialog) => {
      screen.open(id);
      setIntent((current) => ({ dialog, nonce: (current?.nonce ?? 0) + 1 }));
    },
    [screen.open],
  );

  const pendingOf = (target: DeployTarget) =>
    targets.find((row) => sameTarget(target, row.wire));
  const retry = useRetryOperation(screen, (target) => {
    const row = pendingOf(target);
    if (row?.pending === undefined) return null;
    return {
      operation: row.pending,
      subject:
        row.updateName === null
          ? null
          : { name: row.updateName, rows: [row.id] },
      mark: editedCopyMark(row.primitives.map((primitive) => primitive.copy)),
    };
  });

  const targets: TargetRow[] = [
    ...(globalDeploy.data
      ? globalRows(
          globalDeploy.data,
          driftViewModel(globalDrift),
          globalDeploy.isError,
        )
      : []),
    ...repoEntries.map((entry, index) =>
      repoRow(
        entry,
        repoPaths,
        repoDeploy[index] ?? { data: undefined, isError: false },
        driftViewModel(repoDrift[index] ?? { data: undefined, isError: false }),
      ),
    ),
  ];
  const reading: Freshness = {
    readAt: [
      globalDeploy.dataUpdatedAt,
      globalDrift.dataUpdatedAt,
      ...repoDeploy.map((query) => query.dataUpdatedAt),
      ...repoDrift.map((query) => query.dataUpdatedAt),
      // The server keeps a release comparison that later failed, so it can
      // be older than the read that carried it.
      ...targets.map((row) => row.head?.comparedAt),
    ],
    outcome: "untracked",
  };
  const freshness = freshnessLine(reading, now);
  const skillsList = (row: TargetRow): SkillsListBasis => {
    const index = repoPaths.findIndex((path) => repoRowId(path) === row.id);
    const deploy = index === -1 ? globalDeploy : repoDeploy[index];
    const drift = index === -1 ? globalDrift : repoDrift[index];
    // Each answer, data or error, moves one of its query's two timestamps.
    const answeredAt = (query: typeof deploy | typeof drift) =>
      `${query?.dataUpdatedAt ?? 0}:${query?.errorUpdatedAt ?? 0}`;
    return {
      checked: drift?.data !== undefined || drift?.isError === true,
      readVersion: `${answeredAt(deploy)}/${answeredAt(drift)}`,
      listFit,
    };
  };

  const rows: TargetTableRow[] = targets.map((row) => ({
    ...row,
    actions: targetMenuItems(row, retry.isRetrying(row.wire)),
    links: targetLinkItems(row),
    busy: retry.isRetrying(row.wire),
    compared: freshness,
  }));
  const isColdStart =
    isRead &&
    globalDeploy.data.primitives.length === 0 &&
    globalDeploy.data.skipped.length === 0 &&
    repoPaths.length === 0;

  const onAction = useCallback(
    (row: TargetTableRow, action: TargetAction) => {
      // Deploy skill adds a skill, so it opens the view of skills.
      if (action === "deploy") {
        navigate(inventoryPathFor("skill"));
        return;
      }
      openFromMenu(
        row.id,
        action === "update" || action === "import" ? action : null,
      );
      if (action === "retry") retry.run(row.wire);
    },
    [navigate, openFromMenu, retry],
  );
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const columns = useMemo(
    () =>
      deployStateColumns({
        onAction: (row, action) => onActionRef.current(row, action),
      }),
    [],
  );

  const groupLines = (key: string) =>
    isColdStart && rows.length === 0
      ? null
      : emptyGroupLines(key, {
          filtered: view.filterCount > 0,
          global: globalDeploy.isSuccess
            ? {
                tools: globalDeploy.data.detectedTools.length,
                skipped: globalDeploy.data.skipped,
              }
            : null,
          repositories: registry.isSuccess ? repoPaths.length : null,
        });
  const view: ViewOptions<TargetTableRow> = useViewOptions(rows, {
    oneOf: [
      {
        label: TARGET_LABEL,
        options: KIND_OPTIONS,
        of: (row) => row.group,
        initial: "all",
      },
    ],
    status: {
      words: TARGET_STATUS_WORDS,
      of: (row) => row.status?.word ?? null,
    },
    groupings: [
      {
        ...BY_TARGET,
        groups: {
          ...BY_TARGET.groups,
          // An empty group says what fills it; a failed read is the notice's,
          // a filtered-out group is No filter match's, and a cold start with no
          // target at all is the empty state's.
          message: (key: string) => blockLines(groupLines(key)),
          messageText: (key: string) => {
            const first = groupLines(key)?.[0];
            return first === undefined ? null : plainText(first);
          },
        },
      },
    ],
    defaultGrouping: BY_TARGET.value,
    columns: COLUMN_OPTIONS,
  });

  return (
    <TableScreen
      search={null}
      state={state}
      band={{
        summary: {
          // The rows' Compared stays untracked; the band states the failed read.
          freshness: {
            ...reading,
            outcome: notRead.length > 0 ? "fetch-failed" : "fetched",
          },
          healthy: IN_SYNC.word,
          counts: view.statusCounts(TARGET_CHIPS),
        },
        facts:
          isRead && !isColdStart
            ? [
                {
                  label: TARGETS_FACT,
                  value: String(rows.length),
                  icon: <Icon of={Target} />,
                  machine: false,
                },
              ]
            : [],
        labelsBelowRem: LABELS_BELOW_REM,
        countsBelowRem: COUNTS_BELOW_REM,
        writing: rows.some((row) => row.busy),
      }}
      rereading={screen.reading}
      firstReadRows={8}
      rows={rows}
      columns={columns}
      rowId={(row) => row.id}
      subRows={folderSubRows}
      view={view}
      noMatch={NO_FILTER_MATCH}
      empty={{ ...NO_TARGETS, icon: <Icon of={LayoutList} /> }}
      pane={(row, frame) => (
        <TargetDetailPane
          row={row}
          {...frame}
          initialFocus={intent?.dialog ? null : undefined}
          onRetry={() => retry.run(row.wire)}
          isRetrying={retry.isRetrying(row.wire)}
          retryFailure={retry.failure(row.wire)}
          compared={freshness}
          skillsList={skillsList(row)}
          foot={targetPaneActions(row, onAction)}
          dialogs={
            <TargetActions
              key={`${row.id}:${intent?.nonce ?? 0}`}
              row={row}
              dialog={intent?.dialog ?? null}
            />
          }
        />
      )}
    />
  );
}

function blockLines(lines: Copy[] | null) {
  return lines === null
    ? null
    : lines.map((line) => (
        <span key={plainText(line)} className="block">
          <PhraseText copy={line} />
        </span>
      ));
}

type TargetDialog = "update" | "import" | null;

// The dialogs the pane's foot opens. It owns the Update mutation, so the
// dialog stays mounted through the run and keeps its outcome (#980).
function TargetActions({
  row,
  dialog,
}: {
  row: TargetRow;
  dialog: TargetDialog;
}) {
  const [updating, setUpdating] = useState(dialog === "update");
  const [importing, setImporting] = useState(dialog === "import");
  return (
    <>
      {importing ? (
        <ImportLocalEditsAction
          targetName={row.updateName}
          target={row.wire}
          only={null}
          onClose={() => setImporting(false)}
        />
      ) : null}
      {updating ? (
        <UpdateTargetAction
          targetName={row.updateName}
          target={row.wire}
          onClose={() => setUpdating(false)}
        />
      ) : null}
    </>
  );
}
