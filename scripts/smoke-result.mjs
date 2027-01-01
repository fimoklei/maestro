import { SEED_COMMAND } from "./table-fit.mjs";

const passed = (reason) => ({ outcome: "passed", exitCode: 0, reason });
const failed = (reason) => ({ outcome: "failed", exitCode: 1, reason });
export const couldNotRun = (reason) => ({
  outcome: "could not run",
  exitCode: 2,
  reason,
});

export function cockpitResult(identity) {
  return identity.ok
    ? passed("the cockpit belongs to this checkout's `pnpm smoke` run.")
    : couldNotRun(
        `${identity.reason}. Only a cockpit started by \`pnpm smoke\` from this checkout counts.`,
      );
}

export function fitResult({ failures, unmeasured, skipped, measured }) {
  if (failures.length > 0)
    return failed(
      `${failures.length} ${failures.length === 1 ? "fault" : "faults"}, listed above.`,
    );
  if (unmeasured.length > 0 || skipped.length > 0)
    return couldNotRun(
      `not everything was measured. Run \`${SEED_COMMAND}\`, then \`pnpm smoke:fit\` again.`,
    );
  return passed(
    `every table fits its scroll container, band 2 shows each value whole, an open pane stays in its panel and the selection bar's buttons share one height (${measured} measurements).`,
  );
}
