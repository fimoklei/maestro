import { rereadLabel } from "../ui/control-labels";

// Shown by both gates while the inventory config read is in flight.
export const LOADING_INVENTORY_CONNECTION = "Loading the Inventory connection…";

// The failed Inventory read on every surface that shows it, naming the screen's
// own Re-read; the action rides at the call site.
export const inventoryNotRead = (screen: string) =>
  ({
    level: "error",
    label: "Couldn't read the Inventory",
    message: `Select ${rereadLabel(screen)} to try again.`,
  }) as const;
export const INVENTORY_NOT_READ = inventoryNotRead("Skills");

export const targetCount = (count: number): string =>
  `${count} ${count === 1 ? "target" : "targets"}`;
