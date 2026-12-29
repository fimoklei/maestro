import { CATEGORY_NOT_ADDED } from "../categories/categories-copy";
import { RowCategoryControl } from "../categories/row-category-control";
import { AnchoredFloat } from "../ui/anchored-float";
import type { GroupedListGroup } from "../ui/grouped-list";
import type { Problem } from "../ui/notice";
import { importChecklistGroups } from "./import-checklist-groups";
import { ImportRowCategoryMenu } from "./import-row-category-choice";
import type { ImportChecklist } from "./use-import-checklist";

/**
 * The checklist's groups as a dialog lists them, each row that takes a
 * Category with its control and the menu floating from it, and a refused
 * add under the row.
 */
export function importChecklistRows<Refusal>(
  { rows, rowCategory }: Pick<ImportChecklist<Refusal>, "rows" | "rowCategory">,
  problemOf: (refusal: Refusal) => Problem,
  isRunning: boolean,
): GroupedListGroup[] {
  return importChecklistGroups(rows ?? [], problemOf, (row) => {
    const category = rowCategory(row);
    if (category === null) return {};
    return {
      control: (describedBy) => (
        <AnchoredFloat
          open={category.open}
          width="menu"
          anchor={
            <RowCategoryControl
              name={category.name}
              value={category.value}
              open={category.open}
              describedBy={describedBy}
              disabled={isRunning}
              onToggle={category.toggleMenu}
            />
          }
        >
          <ImportRowCategoryMenu category={category} />
        </AnchoredFloat>
      ),
      ...(!category.open && category.addFailed
        ? { problem: { tone: "failed" as const, ...CATEGORY_NOT_ADDED } }
        : {}),
    };
  });
}
