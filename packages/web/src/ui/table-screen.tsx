import type { RowData, SortingState } from "@tanstack/react-table";
import { RefreshCw } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type Band, BandRow } from "./band";
import { bandSummary } from "./band-summary";
import { Button } from "./button";
import { cn } from "./cn";
import { rereadLabel } from "./control-labels";
import { DataTable, type DataTableProps, type RowGroups } from "./data-table";
import { DetailPaneSlot } from "./detail-pane";
import { EmptyState, type EmptyStateProps } from "./empty-state";
import { placeFocus } from "./focus-origin";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { useMotionCue } from "./motion";
import { Notice, type NoticeContent } from "./notice";
import { OptionMenu } from "./option-menu";
import { Panel } from "./panel";
import { ScreenFocusContext } from "./screen-focus";
import { ScrollRegion } from "./scroll-region";
import {
  type MatchRanges,
  type SearchedField,
  type SearchHit,
  shownRows,
} from "./search-rows";
import { StatusRegion } from "./status-region";
import type { LandedWrites, TableScreenState } from "./use-table-screen";
import type { ViewOptions } from "./use-view-options";
import { ScreenWritesContext } from "./use-write-action";
import { CLEAR_FILTERS } from "./view-options-copy";

/** What a screen's pane spreads onto its `DetailPane`. */
type PaneFrame = {
  position: { index: number; count: number } | null;
  onPage: (step: -1 | 1) => void;
  onClose: () => void;
  getTriggerElement: () => HTMLElement | null;
};

type TableScreenBase<T extends RowData> = {
  state: TableScreenState;
  /** Band 1's primary action. */
  action?: ReactNode;
  rows: T[];
  columns: DataTableProps<T>["columns"];
  rowId: (row: T) => string;
  groups?: RowGroups<T>;
  /** Band 2's facts and Read, which narrow with the band. */
  band?: Band;
  /** The screen's own re-read is running: Re-read spins. */
  rereading: boolean;
  /** Skeleton rows on a first read, before any row is known. */
  firstReadRows: number;
  search: SearchHit<T>[] | null;
  /** Rows carry a checkbox for a bulk action. */
  selection?: DataTableProps<T>["selection"];
  /** Read-only rows under a row, such as Global's folders. */
  subRows?: DataTableProps<T>["subRows"];
  /** Follows the last row while rows are chosen, held in view as the table scrolls. */
  selectionBar?: ReactNode;
  /** In place of the table when the narrowing leaves no row; an active filter adds Clear filters. */
  noMatch?: Omit<EmptyStateProps, "headingLevel">;
  /** In place of the table once a read answered with no rows; none: nothing. */
  empty?: Omit<EmptyStateProps, "headingLevel">;
  /** The open row's pane, built on `DetailPane`; none: rows do not open. */
  pane?: (row: T, frame: PaneFrame) => ReactNode;
  /** The screen's dialogs. */
  children?: ReactNode;
  /** The outcome of the reader's own action at the top of the panel, closable. */
  outcome?: TableScreenOutcome | null;
};

const searchedFieldOf = (columnId: string): SearchedField | null => {
  switch (columnId) {
    case "name":
    case "description":
    case "category":
      return columnId;
    default:
      return null;
  }
};

export type TableScreenOutcome = {
  notice: NoticeContent;
  onDismiss: () => void;
};

// Filter and Display take their cause from the frame's own failed-read
// notice, so a screen with its own notice has no view options.
export type TableScreenProps<T extends RowData> = TableScreenBase<T> &
  (
    | {
        /** Filter and Display, from `useViewOptions`; they narrow, group and switch columns. */
        view?: ViewOptions<T>;
        notice?: never;
      }
    | {
        view?: never;
        /** A screen-specific failed-read notice, in place of the screen-wide one. */
        notice: ReactNode;
      }
  );

// The panel frame every table screen shares: bands, the one status region,
// the failed-read notice, the skeleton, the table or its empty state, and the
// detail pane with its paging and focus return.
export function TableScreen<T extends RowData>({
  state,
  action,
  rows,
  columns,
  rowId,
  groups,
  band,
  rereading,
  firstReadRows,
  search,
  view,
  selection,
  subRows,
  selectionBar,
  noMatch,
  empty,
  pane,
  notice,
  outcome,
  children,
}: TableScreenProps<T>) {
  const [order, setOrder] = useState<string[]>([]);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [searchSorting, setSearchSorting] = useState<SortingState>([]);
  const [searched, setSearched] = useState(false);
  if ((search !== null) !== searched) {
    setSearched(search !== null);
    setSearchSorting([]);
  }
  const gridRef = useRef<HTMLTableElement>(null);
  const getTriggerElement = useCallback(() => gridRef.current, []);
  const { openId, open } = state;

  const markedById = new Map(
    (search ?? []).map((hit) => [rowId(hit.row), hit.marked]),
  );
  const marked = (id: string, columnId: string): MatchRanges | null => {
    const field = searchedFieldOf(columnId);
    return field === null ? null : (markedById.get(id)?.[field] ?? null);
  };
  const visible = shownRows(rows, search, (row) => view?.shown(row) ?? true);
  const openRow =
    pane === undefined
      ? null
      : (rows.find((row) => rowId(row) === openId) ?? null);
  const openIndex = openId === null ? -1 : order.indexOf(openId);
  const openNamesNoRow =
    pane !== undefined &&
    openId !== null &&
    openRow === null &&
    state.settled &&
    !state.reading;
  useEffect(() => {
    if (openNamesNoRow) open(null);
  }, [openNamesNoRow, open]);
  const shownGroups = view === undefined ? groups : view.groups;
  // In view: its pane is open, or a Filter shows it and its group is open.
  // A layout effect, so it is current before the screen's settling effect.
  const inView = (id: string) =>
    (openRow !== null && openId === id) ||
    visible.some(
      (row) =>
        rowId(row) === id &&
        !(
          shownGroups !== undefined && state.collapsed.has(shownGroups.key(row))
        ),
    );
  useLayoutEffect(() => {
    state.inView.current = inView;
    state.inTable.current = (id) => rows.some((row) => rowId(row) === id);
  });
  const [glowedWrites, setGlowedWrites] = useState<LandedWrites | null>(null);
  const [glow, setGlow] = useState<{
    rows: readonly string[];
    cue: number | null;
  }>({ rows: [], cue: null });
  if (state.landedWrites !== null && state.landedWrites !== glowedWrites) {
    setGlowedWrites(state.landedWrites);
    const rows = state.landedWrites
      .inRegion(inView)
      .flatMap((result) => ("rows" in result ? result.rows : []));
    if (rows.length > 0) setGlow({ rows, cue: (glow.cue ?? 0) + 1 });
  }
  const glowing = useMotionCue("row-settle", glow.cue);
  const writes = useMemo(
    () => ({ report: state.report, settle: state.settle, open: state.open }),
    [state.report, state.settle, state.open],
  );
  // An unread group says so in its own line, so it is never drawn as empty.
  const speaking =
    shownGroups?.order?.filter(
      (key) => (shownGroups.message?.(key) ?? null) !== null,
    ) ?? [];
  const showTable = state.skeleton || visible.length > 0 || speaking.length > 0;
  // One notice per band: a failed read replaces the empty state.
  const emptyState =
    !state.settled || state.notice !== null
      ? undefined
      : rows.length > 0
        ? view === undefined || view.filterCount === 0 || noMatch === undefined
          ? noMatch
          : {
              ...noMatch,
              action: (
                <Button variant="quiet" onClick={view.clearFilters}>
                  {CLEAR_FILTERS}
                </Button>
              ),
            }
        : empty;
  // Filter and Display give the words the frame drew in place of rows; while
  // skeleton rows stand in, it drew no cause, so they stay usable.
  const drawnCause = (): string | undefined => {
    if (state.notice !== null) return state.notice.label;
    if (!state.settled) {
      // The summary's word never depends on the read's age.
      return band === undefined
        ? undefined
        : (bandSummary(band.summary, new Date()).word ?? undefined);
    }
    if (!showTable) return emptyState?.title;
    if (state.skeleton || speaking.length === 0) return undefined;
    // The first line alone: the rest says how to fill the other groups.
    return (
      speaking
        .map((key) => shownGroups?.messageText?.(key) ?? null)
        .find((text) => text !== null) ?? undefined
    );
  };
  const viewCause = view?.blocked ? drawnCause() : undefined;

  // Focus whose row left goes to the row now in its place, which the grid's
  // cursor keeps, else Re-read; focus whose opener left goes to the pane first.
  const frameRef = useRef<HTMLDivElement>(null);
  const focusInTable = useRef(false);
  const toRow = useRef(() => {});
  toRow.current = () =>
    placeFocus(
      showTable && visible.length > 0
        ? gridRef.current
        : state.rereadRef.current,
    );
  const refocus = useCallback(() => {
    const heading = frameRef.current?.querySelector<HTMLElement>(
      "[data-pane-heading]",
    );
    if (heading) placeFocus(heading);
    else toRow.current();
  }, []);
  const shownIds = visible.map(rowId).join("\n");
  // An added row is selected and focused once a read shows it.
  const addedShown =
    state.addedId !== null &&
    visible.some((row) => rowId(row) === state.addedId);
  useEffect(() => {
    if (!addedShown) return;
    placeFocus(gridRef.current);
    state.markAdded(null);
  }, [addedShown, state.markAdded]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: fires when the shown rows change
  useEffect(() => {
    if (!focusInTable.current) return;
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    focusInTable.current = false;
    toRow.current();
  }, [shownIds, showTable]);

  return (
    <ScreenWritesContext.Provider value={writes}>
      <ScreenFocusContext.Provider value={refocus}>
        <Panel
          title={state.name}
          action={action}
          band2={
            <BandRow band={band}>
              <IconButton
                ref={state.rereadRef}
                label={rereadLabel(state.name)}
                busy={rereading}
                onClick={state.reread}
              >
                <Icon of={RefreshCw} />
              </IconButton>
              {view?.menus.map((menu) => (
                <OptionMenu
                  key={menu.label}
                  {...menu}
                  unavailable={viewCause}
                />
              ))}
            </BandRow>
          }
        >
          {/* Mounted before any read, so its first announcement is heard. */}
          <StatusRegion>{state.announcement}</StatusRegion>
          {/* Side by side; under 44rem an open pane takes the table's place. */}
          <div ref={frameRef} className="relative flex h-[100cqh]">
            <div
              className={cn(
                "relative flex min-h-0 min-w-0 flex-1 flex-col",
                "@max-[44rem]:[&:has(+[data-pane-slot])]:hidden",
              )}
            >
              {outcome == null ? null : (
                <div className="p-panel">
                  <Notice
                    trigger="user-action"
                    notice={outcome.notice}
                    onDismiss={() => {
                      // Nothing follows it: focus goes to Re-read.
                      placeFocus(state.rereadRef.current);
                      outcome.onDismiss();
                    }}
                  />
                </div>
              )}
              {notice ?? (
                // Mounted before a failure is, so it is announced (#465); the
                // padding comes only with the notice.
                <div className={state.notice === null ? undefined : "p-panel"}>
                  <Notice trigger="load" notice={state.notice} />
                </div>
              )}
              {showTable ? (
                <ScrollRegion
                  aria-busy={state.reading || undefined}
                  onFocus={() => {
                    focusInTable.current = true;
                  }}
                  onBlur={(event) => {
                    // A removed element blurs toward nothing; that focus is lost.
                    if (event.relatedTarget !== null)
                      focusInTable.current = false;
                  }}
                  className="flex-1"
                >
                  <DataTable
                    ref={gridRef}
                    label={`${state.name} table`}
                    columns={columns}
                    data={visible}
                    getRowId={rowId}
                    loading={state.skeleton}
                    arriving={state.arriving}
                    skeletonRows={Math.min(rows.length || firstReadRows, 30)}
                    groups={
                      shownGroups === undefined
                        ? undefined
                        : {
                            ...shownGroups,
                            collapsed: state.collapsed,
                            onToggle: state.toggleGroup,
                          }
                    }
                    columnVisibility={
                      view === undefined
                        ? undefined
                        : Object.fromEntries(
                            [...view.hidden].map((id) => [id, false]),
                          )
                    }
                    openRowId={openRow === null ? null : openId}
                    cursorRowId={state.addedId}
                    onRowOpen={
                      pane === undefined
                        ? undefined
                        : (row) =>
                            open(openId === rowId(row) ? null : rowId(row))
                    }
                    onRowOrderChange={setOrder}
                    sorting={
                      search === null
                        ? { state: sorting, onChange: setSorting }
                        : { state: searchSorting, onChange: setSearchSorting }
                    }
                    selection={selection}
                    subRows={subRows}
                    marked={marked}
                    settled={
                      glowing && glow.cue !== null
                        ? { rows: glow.rows, cue: glow.cue }
                        : null
                    }
                  />
                  {/* In the scroller: under a short list it follows the last
                      row, under a long one it sticks to the panel's foot. */}
                  {selectionBar}
                </ScrollRegion>
              ) : (
                <>
                  {emptyState === undefined ? null : (
                    <EmptyState headingLevel={2} {...emptyState} />
                  )}
                  {selectionBar}
                </>
              )}
            </div>
            <DetailPaneSlot open={openRow !== null && pane !== undefined}>
              {openRow !== null && pane !== undefined
                ? pane(openRow, {
                    position:
                      openIndex === -1
                        ? null
                        : { index: openIndex, count: order.length },
                    onPage: (step) => open(order[openIndex + step] ?? openId),
                    onClose: () => open(null),
                    getTriggerElement,
                  })
                : null}
            </DetailPaneSlot>
          </div>
          {children}
        </Panel>
      </ScreenFocusContext.Provider>
    </ScreenWritesContext.Provider>
  );
}
