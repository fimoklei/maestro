export const EMPTY_HARNESS_SCENARIO = "harness-empty";

export function harnessEmptyMismatch({ stages }) {
  const problems = Object.entries(stages).flatMap(([name, stage]) => {
    if (stage.outcome !== "read") return [`${name} read as "${stage.outcome}"`];
    const count = stage.rows.length;
    return count === 0
      ? []
      : [`${name} with ${count} ${count === 1 ? "row" : "rows"}`];
  });
  return problems.length === 0
    ? null
    : `scenario "${EMPTY_HARNESS_SCENARIO}": expected every stage empty, got ${problems.join("; ")}`;
}

export function refuseBesideEmptyHarness(names, fillingScenarios) {
  if (!names.includes(EMPTY_HARNESS_SCENARIO)) return;
  const filling = names.filter((name) => fillingScenarios.includes(name));
  if (filling.length > 0)
    throw new Error(
      `${EMPTY_HARNESS_SCENARIO} and ${filling.join(", ")} contradict each other: seed them in separate runs`,
    );
}
