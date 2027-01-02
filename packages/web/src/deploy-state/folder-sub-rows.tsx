import { cn } from "../ui/cn";
import type { DataTableSubRow } from "../ui/data-table-sub-row";
import { MachineValue } from "../ui/machine-value";
import { StatusSkeleton } from "../ui/status-skeleton";
import type { TargetRow } from "./target-rows";

export function folderSubRows(
  row: Pick<TargetRow, "id" | "folders">,
): DataTableSubRow[] {
  return (row.folders ?? []).flatMap((folder) =>
    folder.line.kind === "no-row"
      ? []
      : [
          {
            id: `${row.id}:${folder.path}`,
            cells: {
              name: (
                <span className="flex min-w-0 items-center pl-4">
                  <span className="max-w-1/2 shrink-0 truncate pr-inline text-gray-11">
                    <MachineValue>{folder.path}</MachineValue>
                  </span>{" "}
                  {folder.line.kind === "reading" ? (
                    <StatusSkeleton />
                  ) : (
                    <span
                      className={cn(
                        "min-w-0 truncate text-meta",
                        folder.line.muted && "text-gray-11",
                      )}
                    >
                      {folder.line.text}
                    </span>
                  )}
                </span>
              ),
            },
          },
        ],
  );
}
