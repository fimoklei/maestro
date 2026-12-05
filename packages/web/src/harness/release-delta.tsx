import type { HarnessChange, PendingMovement } from "@maestro/core";
import { DialogGroupHeading } from "../ui/dialog-group-heading";
import { DialogTable } from "../ui/dialog-table";
import { CHANGE_WORD } from "./change-words";
import { CATEGORIES_NAME } from "./item-words";
import { STAGE_NAMES } from "./stage-copy";

// The table's row order.
const ORDER: readonly HarnessChange[] = [
  "addition",
  "edit",
  "rename",
  "deletion",
];

// Change, then Author, in spacing steps: 80px each.
const COLUMNS = [
  { name: "Name", width: null },
  { name: "Change", width: 20 },
  { name: "Author", width: 20 },
] as const;

// The list under the Name its Harness row shows; core names it by its type.
const movementName = (movement: PendingMovement): string => {
  if (movement.type === "categories") {
    return CATEGORIES_NAME;
  }
  return movement.previousName === undefined
    ? movement.name
    : `${movement.previousName} → ${movement.name}`;
};

export function ReleaseDelta({ movements }: { movements: PendingMovement[] }) {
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
      })),
  );
  return (
    <section className="flex min-w-0 flex-col">
      <div className="-mx-dialog">
        <DialogGroupHeading
          as="h3"
          label={label}
          count={movements.length}
          dot={null}
        />
      </div>
      <DialogTable
        label={label}
        placement="panel"
        columns={COLUMNS}
        rows={rows}
      />
    </section>
  );
}
