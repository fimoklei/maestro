import { describe, expect, it } from "vitest";
import { cockpitResult, fitResult } from "../../scripts/smoke-result.mjs";

const fit = {
  failures: [],
  unmeasured: [],
  skipped: [],
  measured: 90,
  bars: ["Skills"],
};
const tooWide = "Skills, viewport 390px: the table is 48px wider";

describe("cockpitResult", () => {
  it("passes a cockpit this checkout started", () => {
    expect(cockpitResult({ ok: true })).toMatchObject({
      outcome: "passed",
      exitCode: 0,
    });
  });

  it("could not run on a cockpit of another checkout, and says why", () => {
    expect(
      cockpitResult({ ok: false, reason: "port 20001 is held by pid 7" }),
    ).toEqual({
      outcome: "could not run",
      exitCode: 2,
      reason:
        "port 20001 is held by pid 7. Only a cockpit started by `pnpm smoke` from this checkout counts.",
    });
  });
});

describe("fitResult", () => {
  it("passes when everything was measured and fits", () => {
    expect(fitResult(fit)).toMatchObject({ outcome: "passed", exitCode: 0 });
  });

  it("fails on a table that does not fit", () => {
    expect(fitResult({ ...fit, failures: [tooWide] })).toEqual({
      outcome: "failed",
      exitCode: 1,
      reason: "1 fault, listed above.",
    });
  });

  it("could not run with other test data, and names the command that seeds it", () => {
    expect(
      fitResult({ ...fit, unmeasured: ["the longest name is short"] }),
    ).toEqual({
      outcome: "could not run",
      exitCode: 2,
      reason:
        "not everything was measured. Run `pnpm smoke:ready --scenario behind,edits-in-harness`, then `pnpm smoke:fit` again.",
    });
  });

  it("could not run when a screen showed no rows", () => {
    expect(fitResult({ ...fit, skipped: ["Harness"] })).toMatchObject({
      outcome: "could not run",
      exitCode: 2,
    });
  });

  it("stays failed when something else was not measured", () => {
    expect(
      fitResult({ ...fit, failures: [tooWide], unmeasured: ["no rows"] }),
    ).toMatchObject({ outcome: "failed", exitCode: 1 });
  });
});
