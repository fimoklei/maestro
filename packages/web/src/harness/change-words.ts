import type { HarnessChange } from "@maestro/core";

/** What a change does, in the one word every screen uses for it. */
// "Deletion", never "Removal": remove belongs to deployed copies alone.
export const CHANGE_WORD: Record<HarnessChange, string> = {
  addition: "Addition",
  edit: "Edit",
  rename: "Rename",
  deletion: "Deletion",
};
