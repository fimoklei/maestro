import type { RowData } from "@tanstack/react-table";
import { ListFilter, SlidersHorizontal } from "lucide-react";
import { useSearchParams } from "react-router";
import { type BandCount, countOf, type StatusChip } from "./band-summary";
import type { RowGroups } from "./data-table";
import { NOT_READ_YET } from "./freshness";
import { Icon } from "./icon";
import type { OptionMenuProps } from "./option-menu";
import {
  ALL,
  COLUMNS_LABEL,
  DISPLAY_LABEL,
  FILTER_LABEL,
  GROUP_BY_LABEL,
  NONE,
  STATUS_LABEL,
} from "./view-options-copy";
import {
  ALL_VALUE,
  readView,
  type ViewDefaults,
  type ViewState,
  writeView,
} from "./view-params";

type Option = { value: string; label: string };
type Groups<T extends RowData> = RowGroups<T>;

type OneOfFilter<T extends RowData> = {
  label: string;
  param: string;
  options: readonly Option[];
  of: (row: T) => string;
  /** The value it starts at; one that matches no option reads as All. */
  initial: string;
};

export interface ViewOptionsConfig<T extends RowData> {
  /** The one-of filters, such as Target on Deploy-state. "All" is added to each. */
  oneOf: readonly OneOfFilter<T>[];
  /** Status words worst first, as Filter lists them and Status groups them; null on a table with no Status column. */
  status: {
    words: readonly string[];
    of: (row: T) => string | null;
  } | null;
  /** The screen's own groupings; None and Status are added. */
  groupings: readonly (Option & { groups: Groups<T> })[];
  /** The grouping until the operator picks one; it may change between renders. */
  defaultGrouping: string;
  /** The columns Display can switch off, by column id; `off` starts one hidden. */
  columns: readonly (Option & { off?: boolean })[];
}

export type ViewOptions<T extends RowData> = {
  shown: (row: T) => boolean;
  groups: Groups<T> | undefined;
  hidden: ReadonlySet<string>;
  filterCount: number;
  /** No row to narrow, group or hide: neither menu can be used. */
  blocked: boolean;
  /** Sets every filter back to All, so each row shows again. */
  clearFilters: () => void;
  /** Band 2's counts over every row, each wired to the status filter. */
  statusCounts: (chips: readonly StatusChip[]) => BandCount[];
  /** Filter, then Display, for band 2. */
  menus: readonly [OptionMenuProps, OptionMenuProps];
};

const toggle = (set: ReadonlySet<string>, value: string) => {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
};

/** A table screen's Filter and Display: their state, and what they do to the table. */
export function useViewOptions<T extends RowData>(
  rows: readonly T[],
  config: ViewOptionsConfig<T>,
): ViewOptions<T> {
  const { oneOf, status } = config;
  const [params, setParams] = useSearchParams();

  const groupings = [
    { value: "none", label: NONE, groups: undefined },
    ...config.groupings,
    ...(status === null
      ? []
      : [
          {
            value: "status",
            label: STATUS_LABEL,
            groups: {
              key: (row: T) => status.of(row) ?? NOT_READ_YET,
              order: status.words,
            },
          },
        ]),
  ];
  const defaults: ViewDefaults = {
    oneOf: oneOf.map((filter) => ({
      param: filter.param,
      options: filter.options.map((option) => option.value),
      initial: filter.initial,
    })),
    statuses: status?.words ?? [],
    groupings: groupings.map((each) => each.value),
    grouping: config.defaultGrouping,
    columns: config.columns.map((column) => column.value),
    hidden: config.columns
      .filter((column) => column.off)
      .map((column) => column.value),
  };
  const view = readView(params, defaults);
  const { statuses, grouping, hidden } = view;
  const change = (next: (current: ViewState) => Partial<ViewState>) =>
    setParams(
      (current) => {
        const read = readView(current, defaults);
        return writeView(current, { ...read, ...next(read) }, defaults);
      },
      { replace: true },
    );
  const filters = oneOf.map((filter) => ({
    ...filter,
    value: view.picks.get(filter.param) ?? ALL_VALUE,
  }));
  const active = filters.filter((filter) => filter.value !== ALL_VALUE);
  const filterCount = active.length + statuses.size;
  const withOptions = filters.filter((filter) => filter.options.length > 0);
  const listed =
    status === null && withOptions.length === 0 ? filters : withOptions;

  return {
    shown: (row) => {
      const word = status === null ? null : status.of(row);
      return (
        active.every((filter) => filter.of(row) === filter.value) &&
        (statuses.size === 0 || (word !== null && statuses.has(word)))
      );
    },
    groups: groupings.find((each) => each.value === grouping)?.groups,
    hidden,
    filterCount,
    blocked: rows.length === 0,
    clearFilters: () =>
      change(() => ({
        picks: new Map(oneOf.map((filter) => [filter.param, ALL_VALUE])),
        statuses: new Set(),
      })),
    statusCounts: (chips) => {
      if (status === null) return [];
      const words = rows.map(status.of);
      return chips.map(({ covers, ...chip }) => {
        const pressed = covers.every((word) => statuses.has(word));
        return {
          ...chip,
          count: countOf(words, ...covers),
          filter: {
            pressed,
            onToggle: () =>
              change((current) => {
                const next = new Set(current.statuses);
                for (const word of covers) {
                  if (pressed) next.delete(word);
                  else next.add(word);
                }
                return { statuses: next };
              }),
          },
        };
      });
    },
    menus: [
      {
        label: FILTER_LABEL,
        icon: <Icon of={ListFilter} />,
        count: filterCount,
        sections: [
          ...listed.map((filter) => ({
            kind: "radio" as const,
            label: filter.label,
            options: [{ value: ALL_VALUE, label: ALL }, ...filter.options],
            value: filter.value,
            onChange: (value: string) =>
              change((current) => ({
                picks: new Map(current.picks).set(filter.param, value),
              })),
          })),
          ...(status === null
            ? []
            : [
                {
                  kind: "check" as const,
                  label: STATUS_LABEL,
                  options: status.words.map((word) => ({
                    value: word,
                    label: word,
                  })),
                  values: statuses,
                  onToggle: (value: string) =>
                    change((current) => ({
                      statuses: toggle(current.statuses, value),
                    })),
                },
              ]),
        ],
      },
      {
        label: DISPLAY_LABEL,
        icon: <Icon of={SlidersHorizontal} />,
        sections: [
          // None alone groups nothing, so it is no choice.
          ...(groupings.length === 1
            ? []
            : [
                {
                  kind: "radio" as const,
                  label: GROUP_BY_LABEL,
                  options: groupings,
                  value: grouping,
                  onChange: (value: string) =>
                    change(() => ({ grouping: value })),
                },
              ]),
          {
            kind: "check",
            label: COLUMNS_LABEL,
            options: config.columns.map(({ value, label }) => ({
              value,
              label,
            })),
            values: new Set(
              config.columns
                .map((column) => column.value)
                .filter((value) => !hidden.has(value)),
            ),
            onToggle: (value) =>
              change((current) => ({ hidden: toggle(current.hidden, value) })),
          },
        ],
      },
    ],
  };
}
