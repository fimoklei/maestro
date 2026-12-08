import type { ReactNode } from "react";
import { cn } from "./cn";
import { DIALOG_LIST } from "./dialog-row";
import { LIST_TOKENS, type StatusFamily } from "./status-family";

type Run<Row> = {
  step: string | undefined;
  rows: { row: Row; index: number }[];
};

function stepRuns<Row extends { step?: string }>(
  rows: readonly Row[],
): Run<Row>[] {
  const runs: Run<Row>[] = [];
  rows.forEach((row, index) => {
    const last = runs.at(-1);
    if (last !== undefined && last.step === row.step) {
      last.rows.push({ row, index });
    } else {
      runs.push({ step: row.step, rows: [{ row, index }] });
    }
  });
  return runs;
}

export function StepRunList<Row extends { step?: string }>({
  rows,
  tone,
  renderRow,
}: {
  rows: readonly Row[];
  tone: StatusFamily;
  renderRow: (row: Row, index: number) => ReactNode;
}) {
  return (
    <ul className={DIALOG_LIST}>
      {stepRuns(rows).map((run) =>
        run.step === undefined ? (
          run.rows.map(({ row, index }) => renderRow(row, index))
        ) : (
          <li
            key={run.rows[0]?.index}
            className={cn("flex min-w-0 flex-col", LIST_TOKENS[tone].fill)}
          >
            <ul className="m-0 flex min-w-0 list-none flex-col p-0">
              {run.rows.map(({ row, index }) => renderRow(row, index))}
            </ul>
            <p className="m-0 px-dialog pb-tight font-ui text-gray-11 text-meta">
              {run.step}
            </p>
          </li>
        ),
      )}
    </ul>
  );
}
