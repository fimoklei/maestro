import type { ReactNode } from "react";
import { cn } from "./cn";
import { DialogGroupHeading } from "./dialog-group-heading";

type DialogTableColumn = {
  name: string;
  width: number | null;
};

type DialogTableRow = {
  key: string;
  cells: readonly ReactNode[];
};

const EDGE = "first:pl-dialog last:pr-dialog";

export function DialogTable({
  label,
  heading,
  placement,
  columns,
  rows,
}: {
  label: string;
  heading: { label: string; count: number } | null;
  placement: "band" | "panel";
  columns: readonly DialogTableColumn[];
  rows: readonly DialogTableRow[];
}) {
  return (
    <div className={cn("min-w-0", placement === "panel" && "-mx-dialog")}>
      {heading === null ? null : (
        <DialogGroupHeading
          as="h3"
          label={heading.label}
          count={heading.count}
          dot={null}
          note={null}
          fold={null}
        />
      )}
      <table
        aria-label={label}
        className={cn(
          "w-full table-fixed border-collapse font-ui",
          placement === "panel" && "border-edge border-y",
        )}
      >
        <colgroup>
          {columns.map((column) => (
            <col
              key={column.name}
              style={
                column.width === null
                  ? undefined
                  : { width: `calc(var(--spacing) * ${column.width})` }
              }
            />
          ))}
        </colgroup>
        <thead>
          <tr className="h-row border-divider border-b">
            {columns.map((column) => (
              <th
                key={column.name}
                scope="col"
                className={cn(
                  "px-inline text-left align-middle font-normal text-gray-11 text-meta",
                  EDGE,
                )}
              >
                {column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.key}
              className={cn(
                "h-dialog-row",
                index < rows.length - 1 && "border-divider border-b",
              )}
            >
              {row.cells.map((cell, column) => (
                <td
                  // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its column
                  key={column}
                  title={typeof cell === "string" ? cell : undefined}
                  className={cn(
                    "truncate px-inline py-tight align-middle",
                    EDGE,
                    column === 0
                      ? "font-medium text-gray-12 text-row"
                      : "text-gray-11 text-meta",
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
