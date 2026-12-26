import type { HarnessChange, PendingMovement } from "@maestro/core";
import { DialogTable } from "../ui/dialog-table";
import type { Problem } from "../ui/notice";
import { CHANGE_WORD } from "./change-words";
import { PENDING_RELEASE_COLUMNS } from "./dialog-copy";
import { CATEGORIES_NAME } from "./item-words";
import { STAGE_NAMES } from "./stage-copy";

const ORDER: readonly HarnessChange[] = [
  "addition",
  "edit",
  "rename",
  "deletion",
];

const COLUMNS = [
  { name: PENDING_RELEASE_COLUMNS.name, width: null },
  { name: PENDING_RELEASE_COLUMNS.change, width: 20 },
  { name: PENDING_RELEASE_COLUMNS.author, width: 32 },
];

const movementName = (movement: PendingMovement): string => {
  if (movement.type === "categories") {
    return CATEGORIES_NAME;
  }
  return movement.previousName === undefined
    ? movement.name
    : `${movement.previousName} → ${movement.name}`;
};

export function ReleaseDelta({
  movements,
  skillProblems,
}: {
  movements: PendingMovement[];
  skillProblems: ReadonlyMap<string, Problem>;
}) {
  const label = STAGE_NAMES["pending-release"];
  const rows = ORDER.flatMap((change) =>
    movements
      .filter((movement) => movement.change === change)
      .map((movement) => ({
        key: `${movement.type}:${movement.name}`,
        cells: [
          movementName(movement),
          CHANGE_WORD[movement.change],
          movement.author ?? "Unknown",
        ],
        problem:
          movement.type === "skill"
            ? (skillProblems.get(movement.name) ?? null)
            : null,
      })),
  );
  return (
    <DialogTable
      label={label}
      heading={{ label, count: movements.length }}
      placement="panel"
      columns={COLUMNS}
      rows={rows}
    />
  );
}
