// Adapted from Spectrum UI (Apache-2.0)
import {
  type ColumnDef,
  type ColumnHelper,
  type ColumnVisibilityState,
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  metaHelper,
  type RowData,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import {
  type ComponentProps,
  Fragment,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "./cn";
import { CURRENT_ROW } from "./current-row";
import { DataTableCard, type DataTableCardColumn } from "./data-table-card";
import { AllCheck, checkState, RowCheck } from "./data-table-check";
import { keyHint } from "./data-table-copy";
import { DataTableName } from "./data-table-name";
import { type DataTableSubRow, DataTableSubRows } from "./data-table-sub-row";
import { fitColumns } from "./fit-columns";
import {
  focusWasPlaced,
  lastInputWasPointer,
  placeFocus,
} from "./focus-origin";
import { GridCell } from "./grid-cell";
import { GroupHeader } from "./group-header";
import { HOVER_TRANSITION } from "./hover-transition";
import { rowArriveMark, rowSettleMark, useMotionCue } from "./motion";
import {
  ACTIONS_COLUMN_ID,
  type RowMenuControl,
  RowMenuControlContext,
} from "./row-menu-control";
import { Skeleton } from "./skeleton";
import type { StatusFamily } from "./status-family";
import type { StatusReading } from "./status-reading";
import { useNow } from "./use-now";
import { useWidthRem } from "./use-width-rem";

type DataTableColumnMeta = {
  className?: string;
  align?: "start" | "end";
  /** Fixed width in spacing steps; a column without one takes what is left. */
  width?: number;
  /** A narrow table hides the lowest priority first; without one, never. */
  priority?: number;
};

const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
  columnVisibilityFeature,
  columnMeta: metaHelper<DataTableColumnMeta>(),
});

type Features = typeof dataTableFeatures;
// biome-ignore lint/suspicious/noExplicitAny: a column's value type differs per column, as TanStack's own ColumnDef arrays do
export type DataTableColumn<T extends RowData> = ColumnDef<Features, T, any> & {
  /** The cell's hover card, declared as content: the table draws it. */
  card?: DataTableCardColumn<T>;
  /** The row's name, which the table draws on one line in this column. */
  name?: (row: T) => string;
  /** A finding's glyph before the name; null: none. */
  nameMark?: (row: T) => StatusReading | null;
  status?: (row: T) => StatusReading | null;
};

const columnIdOf = <T extends RowData>(column: DataTableColumn<T>) =>
  column.id ?? ("accessorKey" in column ? String(column.accessorKey) : "");

/** Build a screen's columns against the table's own feature set. */
export function createDataTableColumns<T extends RowData>(
  build: (helper: ColumnHelper<Features, T>) => DataTableColumn<T>[],
): DataTableColumn<T>[] {
  return build(createColumnHelper<Features, T>());
}

interface DataTableSelection<T> {
  /** Accessible name of the checkbox column, e.g. "Select skills". */
  label: string;
  /** Accessible name of one row's checkbox. */
  rowLabel: (row: T) => string;
  selected: ReadonlySet<string>;
  onToggle: (row: T) => void;
  /** Accessible name of the header's checkbox, which picks every shown row. */
  allLabel?: string;
  /** Choose or drop several rows at once: select-all, or a Shift range. */
  onSetSelected?: (rows: T[], select: boolean) => void;
  /** Whether a row carries a checkbox; none: every row does. */
  selectable?: (row: T) => boolean;
  /** Why a row's checkbox cannot be ticked; null: it can. */
  blocked?: (row: T) => string | null;
  /** Accessible name of a group header's checkbox, which picks that group's rows; null: none. */
  groupLabel?: (key: string) => string | null;
}

/** How a screen groups its rows. */
export type RowGroups<T> = {
  /** The group a row belongs to; also its header's words. */
  key: (row: T) => string;
  /** Groups in this order first; any other follows as it first appears. */
  order?: readonly string[];
  /** Words on the right of a group's header, e.g. what its rows wait for. */
  meta?: (key: string) => ReactNode;
} & (
  | { message?: never; messageText?: never }
  | {
      /** One line in place of rows for an empty `order` group; none: not drawn. */
      message: (key: string) => ReactNode | null;
      /** That line in plain words, for a blocked control's tooltip. */
      messageText: (key: string) => string | null;
    }
);

type DataTableGroups<T> = RowGroups<T> & {
  /** The groups drawn folded: their header and count, none of their rows. */
  collapsed: ReadonlySet<string>;
  onToggle: (key: string) => void;
};

export interface DataTableProps<T extends RowData> {
  /** The grid's accessible name, e.g. "Skills table". */
  label: string;
  columns: DataTableColumn<T>[];
  data: T[];
  getRowId: (row: T) => string;
  selection?: DataTableSelection<T>;
  /** Enter on the active row, or a click anywhere in a row. */
  onRowOpen?: (row: T) => void;
  /** The row whose detail is open. */
  openRowId?: string | null;
  /** Takes the cursor once shown, as a row just added does. */
  cursorRowId?: string | null;
  columnVisibility?: ColumnVisibilityState;
  /** Skeleton rows in the table's own shape replace the data. */
  loading?: boolean;
  skeletonRows?: number;
  arriving: boolean;
  /** Rows under a header per group, each header naming its count. */
  groups?: DataTableGroups<T>;
  /** The row ids in the order shown, after sorting and grouping. */
  onRowOrderChange?: (ids: string[]) => void;
  /** Read-only rows drawn under a row; the cursor and a click pass them by. */
  subRows?: (row: T) => readonly DataTableSubRow[];
  settled: { rows: readonly string[]; cue: number } | null;
  ref?: Ref<HTMLTableElement>;
}

const INTERACTIVE = "a,button,input,select,textarea,label";

export function DataTable<T extends RowData>({
  label,
  columns,
  data,
  getRowId,
  selection,
  onRowOpen,
  openRowId = null,
  cursorRowId = null,
  columnVisibility,
  loading = false,
  skeletonRows = 12,
  arriving,
  groups,
  onRowOrderChange,
  subRows,
  settled,
  ref,
}: DataTableProps<T>) {
  const headRow = useRef<HTMLTableRowElement>(null);
  const available = useWidthRem(
    headRow,
    (row) => row.closest("table")?.parentElement,
  );
  const fit = fitColumns(
    columns
      .map((column) => ({
        id: columnIdOf(column),
        width: column.meta?.width,
        priority: column.meta?.priority,
      }))
      .filter((column) => columnVisibility?.[column.id] !== false),
    // The checkbox column is w-8.
    available === null || selection === undefined ? available : available - 2,
  );
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId: (row) => getRowId(row),
    enableSortingRemoval: false,
    sortDescFirst: false,
    // Always controlled: dropping the state would keep the last one hidden.
    state: {
      columnVisibility: {
        ...columnVisibility,
        ...Object.fromEntries(fit.hidden.map((id) => [id, false])),
      },
    },
  });
  const widthOf = (id: string, width: number | undefined) =>
    width === undefined || fit.fluid.includes(id)
      ? undefined
      : `calc(var(--spacing) * ${width})`;
  const sortedRows = table.getRowModel().rows;
  // Grouping reorders the sorted rows; the cursor walks this flat order.
  const blocks =
    groups === undefined
      ? undefined
      : groupKeys(
          [
            ...sortedRows.map((row) => groups.key(row.original)),
            ...(groups.order ?? []).filter(
              (key) => (groups.message?.(key) ?? null) !== null,
            ),
          ],
          groups.order,
        ).map((key) => {
          const all = sortedRows.filter(
            (row) => groups.key(row.original) === key,
          );
          // A folded group keeps its count; the cursor walks none of its rows.
          return { key, all, rows: groups.collapsed.has(key) ? [] : all };
        });
  const rows =
    blocks === undefined ? sortedRows : blocks.flatMap((b) => b.rows);
  const leafColumns = table.getVisibleLeafColumns();
  const cards = new Map(
    columns.flatMap((column) =>
      column.card === undefined ? [] : [[columnIdOf(column), column.card]],
    ),
  );
  const named = columns.find((column) => column.name !== undefined);
  const nameColumn = named === undefined ? undefined : columnIdOf(named);
  const nameOf = named?.name;
  const markOf = named?.nameMark;
  const statusOf = columns.find(
    (column) => column.status !== undefined,
  )?.status;
  // The active row opens one card: the first shown column's that says so.
  const keyboardCard = leafColumns.find(
    (column) => cards.get(column.id)?.keyboard,
  )?.id;
  const gridId = useId();
  const rowDomId = (index: number) => `${gridId}-row-${index}`;

  const [menuRow, setMenuRow] = useState<string | null>(null);
  const menuOpenedByKey = useRef(false);
  const restoreFocus = () => {
    if (!menuOpenedByKey.current) return false;
    menuOpenedByKey.current = false;
    placeFocus(document.getElementById(gridId));
    return true;
  };
  const openActiveMenu = () => {
    const id = rows[active]?.id;
    if (!showRows || id === undefined) return false;
    menuOpenedByKey.current = true;
    setMenuRow(id);
    return true;
  };

  // One Tab stop: the arrows move this cursor, not focus.
  const [cursor, setCursor] = useState(0);
  const [gridFocused, setGridFocused] = useState(false);
  // The keyboard card opens only for keyboard focus, not focus a press handed back.
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  // A row opened from outside (a detail pane's pager) takes the cursor with it.
  const [cursorFor, setCursorFor] = useState<string | null>(null);
  if (cursorFor !== openRowId) {
    setCursorFor(openRowId);
    const opened = rows.findIndex((row) => row.id === openRowId);
    if (opened !== -1) setCursor(opened);
  }
  const [appliedCursorRow, setAppliedCursorRow] = useState<string | null>(null);
  if (appliedCursorRow !== cursorRowId) {
    const added = rows.findIndex((row) => row.id === cursorRowId);
    if (added !== -1 || cursorRowId === null) setAppliedCursorRow(cursorRowId);
    if (added !== -1) setCursor(added);
  }
  const active = Math.min(cursor, Math.max(rows.length - 1, 0));
  // The row last toggled; Shift picks the range from it to the next one.
  const [anchor, setAnchor] = useState<string | null>(null);
  const showRows = !loading && rows.length > 0;

  const order = rows.map((row) => row.id).join("\n");
  const reportOrder = useRef(onRowOrderChange);
  reportOrder.current = onRowOrderChange;
  useEffect(() => {
    reportOrder.current?.(order === "" ? [] : order.split("\n"));
  }, [order]);

  const hasBox = (row: T) => selection?.selectable?.(row) ?? true;
  const blockedOf = (row: T) => selection?.blocked?.(row) ?? null;
  const canTick = (row: T) => hasBox(row) && blockedOf(row) === null;
  const tickable = (of: typeof rows) =>
    of.filter((row) => canTick(row.original));
  const tickableShown = tickable(rows);
  const chosenIn = (of: typeof rows) =>
    selection ? of.filter((row) => selection.selected.has(row.id)).length : 0;
  const allShownChosen =
    tickableShown.length > 0 &&
    chosenIn(tickableShown) === tickableShown.length;
  const setAll = (of: typeof rows, select: boolean) =>
    selection?.onSetSelected?.(
      of.map((row) => row.original),
      select,
    );

  const toggleRow = (index: number, shift: boolean) => {
    const row = rows[index];
    if (row === undefined || selection === undefined) return;
    if (!canTick(row.original)) return;
    const from = rows.findIndex((each) => each.id === anchor);
    setAnchor(row.id);
    if (!shift || from === -1 || selection.onSetSelected === undefined) {
      selection.onToggle(row.original);
      return;
    }
    const [start, end] = from < index ? [from, index] : [index, from];
    setAll(
      tickable(rows.slice(start, end + 1)),
      !selection.selected.has(row.id),
    );
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTableElement>) => {
    setKeyboardFocus(true);
    if (!showRows) return;
    // React bubbles a portal's keys (a row's open menu) through its cell.
    if (!event.currentTarget.contains(event.target as Node)) return;
    // A key typed into a row's own control belongs to that control.
    const target = event.target as HTMLElement;
    if (target !== event.currentTarget && target.closest(INTERACTIVE)) return;

    const move = (next: number) => {
      event.preventDefault();
      const clamped = Math.max(0, Math.min(rows.length - 1, next));
      setCursor(clamped);
      document
        .getElementById(rowDomId(clamped))
        ?.scrollIntoView?.({ block: "nearest" });
    };
    const row = rows[active]?.original;

    switch (event.key) {
      case "ArrowDown":
        return move(active + 1);
      case "ArrowUp":
        return move(active - 1);
      case "PageDown":
        return move(active + 10);
      case "PageUp":
        return move(active - 10);
      case "Home":
        return move(0);
      case "End":
        return move(rows.length - 1);
      case "ContextMenu":
        if (openActiveMenu()) event.preventDefault();
        return;
      case "F10":
        if (event.shiftKey && openActiveMenu()) event.preventDefault();
        return;
      case "Enter":
        if (row === undefined || onRowOpen === undefined) return;
        event.preventDefault();
        onRowOpen(row);
        return;
      case " ":
      case "x":
      case "X":
        if (row === undefined || selection === undefined) return;
        event.preventDefault();
        toggleRow(active, event.shiftKey);
        return;
      case "a":
        // Select all, as a grid's Control+A does (WAI-ARIA APG grid pattern).
        if (!(event.ctrlKey || event.metaKey) || !selection?.onSetSelected) {
          return;
        }
        event.preventDefault();
        setAll(tickableShown, !allShownChosen);
        return;
      default:
        return;
    }
  };

  const spanCount = leafColumns.length + (selection ? 1 : 0);

  // A folded group's rows count too: its count says they are there. Where any
  // group checks its rows, every header keeps the checkbox cell, so the
  // chevrons line up.
  const groupCheck = (key: string, of: typeof rows) => {
    if (selection?.groupLabel === undefined) return undefined;
    const label = selection.groupLabel(key);
    const own = tickable(of);
    if (label === null || own.length === 0) return null;
    return (
      <AllCheck
        label={label}
        disabled={false}
        checked={checkState(chosenIn(own), own.length)}
        onChange={() => setAll(own, chosenIn(own) !== own.length)}
      />
    );
  };

  const renderRow = (row: (typeof rows)[number], index: number) => {
    const id = row.id;
    const boxed = selection !== undefined && hasBox(row.original);
    const isSelected = selection?.selected.has(id) ?? false;
    const isOpen = id === openRowId;
    const arriveMark = arriving ? rowArriveMark(index, rows.length) : undefined;
    const menu: RowMenuControl = {
      open: menuRow === id,
      onOpenChange: (open) => {
        if (open) menuOpenedByKey.current = false;
        setMenuRow(open ? id : null);
      },
      restoreFocus,
    };
    return (
      <RowMenuControlContext.Provider key={id} value={menu}>
        <SettlingRow
          cue={settled?.rows.includes(id) ? settled.cue : null}
          family={statusOf?.(row.original)?.family ?? null}
          id={rowDomId(index)}
          {...arriveMark}
          aria-selected={boxed ? isSelected : undefined}
          aria-current={isOpen || undefined}
          data-active={gridFocused && index === active ? true : undefined}
          // The press focuses the grid, so the cursor moves with it; on click
          // it would ring the previous row until release. Pointer, not mouse: a
          // ⋮ trigger cancels the mouse events, and its row still takes the cursor.
          onPointerDown={(event) => {
            // A pointer event's target is always a Node.
            if (event.currentTarget.contains(event.target as Node)) {
              setCursor(index);
            }
          }}
          onClick={(event) => {
            // A click's target is always a Node.
            if (!event.currentTarget.contains(event.target as Node)) {
              return;
            }
            // Inside the row, checked above: an element.
            if ((event.target as HTMLElement).closest(INTERACTIVE)) {
              return;
            }
            onRowOpen?.(row.original);
          }}
          className={cn(
            "group/row h-row border-divider border-b",
            onRowOpen && "cursor-pointer",
            isOpen ? CURRENT_ROW : "hover:bg-gray-3",
            gridFocused &&
              index === active &&
              "outline-2 outline-blue-9 -outline-offset-2 outline",
            HOVER_TRANSITION,
          )}
        >
          {selection ? (
            <GridCell className="px-inline">
              {boxed ? (
                <RowCheck
                  label={selection.rowLabel(row.original)}
                  checked={isSelected}
                  blocked={blockedOf(row.original)}
                  onToggle={(shift) => toggleRow(index, shift)}
                />
              ) : null}
            </GridCell>
          ) : null}
          {row.getVisibleCells().map((cell) => {
            const meta = cell.column.columnDef.meta;
            const card = cards.get(cell.column.id);
            const value =
              cell.column.id === nameColumn && nameOf !== undefined ? (
                <DataTableName
                  name={nameOf(row.original)}
                  mark={markOf?.(row.original) ?? null}
                />
              ) : (
                <table.FlexRender cell={cell} />
              );
            return (
              <GridCell
                key={cell.id}
                className={cn(
                  "truncate px-inline",
                  meta?.align === "end" && "text-right",
                  meta?.className,
                )}
              >
                {card === undefined ? (
                  value
                ) : (
                  <CardCell
                    card={card}
                    row={row.original}
                    focused={
                      gridFocused &&
                      keyboardFocus &&
                      index === active &&
                      cell.column.id === keyboardCard
                    }
                  >
                    {value}
                  </CardCell>
                )}
              </GridCell>
            );
          })}
        </SettlingRow>
        {subRows === undefined ? null : (
          <DataTableSubRows
            rows={subRows(row.original)}
            columnIds={leafColumns.map((column) => column.id)}
            withCheckbox={selection !== undefined}
            parentOpen={isOpen}
            arriveMark={arriveMark}
          />
        )}
      </RowMenuControlContext.Provider>
    );
  };

  const hint = showRows
    ? keyHint({
        checksRows: selection !== undefined,
        checksAll: selection?.onSetSelected !== undefined,
        opensMenu: columns.some(
          (column) => columnIdOf(column) === ACTIONS_COLUMN_ID,
        ),
      })
    : null;
  const hintId = `${gridId}-keys`;

  return (
    <>
      <table
        ref={ref}
        id={gridId}
        aria-describedby={hint === null ? undefined : hintId}
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: WAI-ARIA's grid pattern builds on a table; the role gives it one Tab stop and arrow keys
        role="grid"
        aria-label={label}
        aria-multiselectable={selection ? true : undefined}
        aria-busy={loading || undefined}
        tabIndex={0}
        aria-activedescendant={
          gridFocused && showRows ? rowDomId(active) : undefined
        }
        onKeyDown={onKeyDown}
        onContextMenu={(event) => {
          // The context-menu key and a screen reader's own gesture arrive here,
          // aimed at the grid; a pointer's right click lands on a cell.
          if (event.target === event.currentTarget && openActiveMenu()) {
            event.preventDefault();
          }
        }}
        onFocus={(event) => {
          if (event.target !== event.currentTarget) return;
          setGridFocused(true);
          setKeyboardFocus(
            !lastInputWasPointer() && !focusWasPlaced(event.currentTarget),
          );
        }}
        onBlur={(event) => {
          if (event.target === event.currentTarget) setGridFocused(false);
        }}
        // The grid draws its own ring on the active row, not around itself.
        className="w-full table-fixed border-collapse text-row outline-none"
      >
        <thead className="sticky top-0 z-10 bg-gray-1">
          {table.getHeaderGroups().map((group) => (
            <tr
              key={group.id}
              ref={headRow}
              className="h-row border-divider border-b"
            >
              {selection ? (
                <th scope="col" className="w-8 px-inline">
                  <span className="sr-only">{selection.label}</span>
                  {selection.allLabel === undefined ? null : (
                    <AllCheck
                      label={selection.allLabel}
                      disabled={!showRows}
                      checked={checkState(
                        chosenIn(tickableShown),
                        tickableShown.length,
                      )}
                      onChange={() => setAll(tickableShown, !allShownChosen)}
                    />
                  )}
                </th>
              ) : null}
              {group.headers.map((header) => {
                const meta = header.column.columnDef.meta;
                const sorted = header.column.getIsSorted();
                const canSort = header.column.getCanSort();
                return (
                  <th
                    key={header.id}
                    scope="col"
                    style={{ width: widthOf(header.column.id, meta?.width) }}
                    aria-sort={
                      !canSort
                        ? undefined
                        : sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : "none"
                    }
                    className={cn(
                      "px-inline text-left font-normal text-gray-11 text-meta",
                      meta?.align === "end" && "text-right",
                      meta?.className,
                    )}
                  >
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={cn(
                          "inline-flex h-6 cursor-pointer items-center gap-tight rounded-control text-inherit hover:text-gray-12",
                          meta?.align === "end" && "flex-row-reverse",
                          HOVER_TRANSITION,
                        )}
                      >
                        <table.FlexRender header={header} />
                        <span aria-hidden="true">
                          {sorted === "asc"
                            ? "↑"
                            : sorted === "desc"
                              ? "↓"
                              : ""}
                        </span>
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: skeletonRows }, (_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: skeleton rows have no identity but their place
                <tr key={index} className="h-row border-divider border-b">
                  {selection ? (
                    <GridCell className="px-inline">
                      <Skeleton className="size-4" />
                    </GridCell>
                  ) : null}
                  {leafColumns.map((column, columnIndex) => (
                    <GridCell
                      key={column.id}
                      className={cn(
                        "px-inline",
                        column.columnDef.meta?.className,
                      )}
                    >
                      {/* Varied widths, as Spectrum's, so the rows read as rows. */}
                      <Skeleton
                        style={{
                          width: `${40 + ((index * 17 + columnIndex * 23) % 45)}%`,
                        }}
                      />
                    </GridCell>
                  ))}
                </tr>
              ))
            : groups !== undefined && blocks !== undefined && blocks.length > 0
              ? blocks.map((block) => (
                  <Fragment key={block.key}>
                    <GroupHeader
                      label={block.key}
                      count={
                        block.all.length === 0 ? undefined : block.all.length
                      }
                      meta={groups.meta?.(block.key)}
                      columnCount={spanCount}
                      collapsed={
                        block.all.length === 0
                          ? undefined
                          : groups.collapsed.has(block.key)
                      }
                      onToggle={() => groups.onToggle(block.key)}
                      check={groupCheck(block.key, block.all)}
                    />
                    {block.all.length === 0 ? (
                      <tr className="h-row border-divider border-b">
                        <GridCell
                          colSpan={spanCount}
                          className="px-inline py-tight text-gray-11"
                        >
                          {groups.message?.(block.key)}
                        </GridCell>
                      </tr>
                    ) : (
                      block.rows.map((row) => renderRow(row, rows.indexOf(row)))
                    )}
                  </Fragment>
                ))
              : rows.map((row, index) => renderRow(row, index))}
        </tbody>
      </table>
      {hint === null ? null : (
        <p id={hintId} className="sr-only">
          {hint}
        </p>
      )}
    </>
  );
}

function SettlingRow({
  cue,
  family,
  ...props
}: ComponentProps<"tr"> & { cue: number | null; family: StatusFamily | null }) {
  const glowing = useMotionCue("row-settle", cue);
  return <tr {...props} {...(glowing ? rowSettleMark(family) : {})} />;
}

function CardCell<T>({
  card,
  row,
  focused,
  children,
}: {
  card: DataTableCardColumn<T>;
  row: T;
  focused: boolean;
  children: ReactNode;
}) {
  const now = useNow();
  const content = card.content(row, now);
  return content === null ? (
    children
  ) : (
    <DataTableCard content={content} focused={focused} ownsEscape={false}>
      {children}
    </DataTableCard>
  );
}

function groupKeys(
  keys: readonly string[],
  order: readonly string[] = [],
): string[] {
  const present = new Set(keys);
  const first = order.filter((key) => present.has(key));
  return [...first, ...[...present].filter((key) => !first.includes(key))];
}
