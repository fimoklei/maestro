export function stepRuns<Row extends { step?: string }>(
  rows: readonly Row[],
): { step: string | undefined; rows: { row: Row; index: number }[] }[] {
  const runs: {
    step: string | undefined;
    rows: { row: Row; index: number }[];
  }[] = [];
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
