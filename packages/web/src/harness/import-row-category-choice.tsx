import { setCategoryFor } from "../categories/categories-copy";
import { CategoryPicker } from "../categories/category-picker";
import type { ImportRowCategory } from "./use-import-checklist";

/** A checklist row's category menu, floating from the row's control. */
export function ImportRowCategoryMenu({
  category,
}: {
  category: ImportRowCategory;
}) {
  return (
    <CategoryPicker
      label={setCategoryFor(category.name)}
      current={category.value}
      initialQuery={category.suggested ?? undefined}
      failure={null}
      add={category.add}
      onPick={category.pick}
      onClose={category.closeMenu}
    />
  );
}
