import type { BulkDeployReport, WriteReport } from "@maestro/core";
import { describe, expect, it } from "vitest";
import {
  type BulkDeployRunState,
  footerAnsweredIn,
  ranWith,
  reportSince,
  rowAnsweredIn,
} from "./bulk-deploy-run-state";

const plan = { toDeploy: ["tdd", "grill"], skippedClean: ["review"] };
const firstRead: WriteReport = { release: "v1.0.0", places: [] };
const secondRead: WriteReport = { release: "v1.1.0", places: [] };

const answer = (outcome: Partial<BulkDeployReport>): BulkDeployReport => ({
  target: { kind: "global" },
  deployed: [],
  attention: [],
  failed: [],
  ...outcome,
});
const held = (name: string, receipt: string) => ({
  name,
  error: "deployed-diverged-from-lock" as const,
  forceable: true,
  copyReceipt: receipt.repeat(64),
});
const RUN = answer({ attention: [held("tdd", "a"), held("grill", "b")] });

const landed = (name: string, version: string, report?: WriteReport) =>
  answer({
    deployed: [{ name, version }],
    ...(report === undefined ? {} : { report }),
  });

describe("bulk deploy run state", () => {
  it("starts a run that reads as its own report", () => {
    const run = ranWith(plan);

    expect(run).toMatchObject({ phase: "ran", plan, latest: null });
    expect(reportSince(RUN, run)).toEqual(RUN);
  });

  it("moves a landed row to Deployed and takes the folders it read back", () => {
    const run = rowAnsweredIn(
      ranWith(plan),
      "tdd",
      landed("tdd", "v1.0.0", firstRead),
    );

    expect(run).toMatchObject({ latest: firstRead });
    expect(reportSince(RUN, run)).toEqual({
      ...RUN,
      deployed: [{ name: "tdd", version: "v1.0.0" }],
      attention: [held("grill", "b")],
    });
  });

  it("keeps the last folders read when a row's deploy reads none back", () => {
    const once = rowAnsweredIn(
      ranWith(plan),
      "tdd",
      landed("tdd", "v1.0.0", firstRead),
    );
    const twice = rowAnsweredIn(once, "grill", landed("grill", "v1.1.0"));

    expect(twice).toMatchObject({ latest: firstRead });
    expect(reportSince(RUN, twice).deployed).toEqual([
      { name: "tdd", version: "v1.0.0" },
      { name: "grill", version: "v1.1.0" },
    ]);
    expect(
      rowAnsweredIn(twice, "review", landed("review", "v1.1.0", secondRead)),
    ).toMatchObject({ latest: secondRead });
  });

  it("gives a refused row the newest reason and receipt, and reads no folder back", () => {
    const run = rowAnsweredIn(
      ranWith(plan),
      "tdd",
      answer({ attention: [held("tdd", "c")], report: firstRead }),
    );

    expect(run).toMatchObject({ latest: null });
    expect(reportSince(RUN, run).attention).toEqual([
      held("tdd", "c"),
      held("grill", "b"),
    ]);
  });

  it("reads the folders back when a row's deploy timed out, for it may have written some", () => {
    const unconfirmed: WriteReport = {
      release: "v1.0.0",
      places: [
        {
          tool: "claude",
          path: null,
          detected: true,
          skills: [
            {
              name: "tdd",
              state: "not-confirmed",
            },
          ],
        },
      ],
    };
    const run = rowAnsweredIn(
      ranWith(plan),
      "tdd",
      answer({
        failed: [{ error: "deploy-timed-out", names: ["tdd"] }],
        report: unconfirmed,
      }),
    );

    expect(run).toMatchObject({ latest: unconfirmed });
  });

  it("drops a row's refusal once the footer's deploy answered", () => {
    const refused = rowAnsweredIn(
      ranWith(plan),
      "tdd",
      answer({ attention: [held("tdd", "c")] }),
    );
    const newest = answer({ attention: [held("tdd", "d")] });

    expect(reportSince(newest, footerAnsweredIn(refused, newest))).toEqual(
      newest,
    );
  });

  it("ignores a row's deploy that lands after the run was left", () => {
    const choosing: BulkDeployRunState = { phase: "choosing" };

    expect(rowAnsweredIn(choosing, "tdd", landed("tdd", "v1.0.0"))).toBe(
      choosing,
    );
  });
});
