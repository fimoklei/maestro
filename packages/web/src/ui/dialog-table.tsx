import type { ReactNode } from "react";
import { cn } from "./cn";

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
  placement,
  columns,
  rows,
}: {
  label: string;
  placement: "band" | "panel";
  columns: readonly DialogTableColumn[];
  rows: readonly DialogTableRow[];
}) {
  return (
    <div
      className={cn(
        "min-w-0",
        placement === "panel" && "-mx-dialog border-edge border-y",
      )}
    >
      <table
        aria-label={label}
        className="w-full table-fixed border-collapse font-ui"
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
                  className={cn(
                    "px-inline py-tight align-middle wrap-break-word",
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
