import type { RowData } from "@tanstack/react-table";
import { NO_CATEGORY } from "../ui/category-menu-copy";
import type { ViewOptionsConfig } from "../ui/use-view-options";
import { ALL_VALUE } from "../ui/view-params";
import { CATEGORY_FACT } from "./categories-copy";

/** A row's category: null for none, undefined while the list is unread. */
type CategoryOf<T> = (row: T) => string | null | undefined;

const GROUPING = "category";
const PARAM = "category";

/** The search that opens a screen with its Category filter at `name`. */
export const categorySearch = (name: string) =>
  `?${new URLSearchParams({ [PARAM]: name })}`;

/** The optional Category column on Skills and Prompts: off until Display shows it. */
export const CATEGORY_COLUMN = {
  value: "category",
  label: CATEGORY_FACT,
  off: true,
} as const;

// Drops out after Description on a narrow window.
export const CATEGORY_COLUMN_META = {
  className: "text-gray-11",
  width: 40,
  priority: 2,
};

/**
 * Filter's Category section, Display's Category grouping and the default
 * grouping, for a screen whose rows each carry one category or none. Without
 * a category the filter has no options and there is no grouping.
 */
export function categoryView<T extends RowData>({
  names,
  of,
  rows,
}: {
  names: readonly string[] | undefined;
  of: CategoryOf<T>;
  rows: readonly T[];
}): Pick<ViewOptionsConfig<T>, "oneOf" | "groupings" | "defaultGrouping"> {
  const filterWith = (options: readonly string[]) => [
    {
      label: CATEGORY_FACT,
      param: PARAM,
      options: options.map((name) => ({ value: name, label: name })),
      of: (row: T) => of(row) ?? NO_CATEGORY,
      initial: ALL_VALUE,
    },
  ];
  if (names === undefined || names.length === 0) {
    return { oneOf: filterWith([]), groupings: [], defaultGrouping: "none" };
  }
  return {
    oneOf: filterWith([
      ...names.filter((name) => name !== ALL_VALUE),
      NO_CATEGORY,
    ]),
    groupings: [
      {
        value: GROUPING,
        label: CATEGORY_FACT,
        groups: {
          key: (row) => of(row) ?? NO_CATEGORY,
          order: [...names, NO_CATEGORY],
        },
      },
    ],
    // Never one No category group: grouped only once a row has a category.
    defaultGrouping: rows.some((row) => of(row) != null) ? GROUPING : "none",
  };
}
