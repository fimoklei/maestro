import type { ReadDriftEntry, ReleaseHead } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { driftViewModel } from "../drift/drift-view-model";
import type { DriftResponse } from "../drift/use-drift";
import { readyView } from "../test-utils";
import { type DeploymentTarget, rollUpDeployment } from "./deployed-rollup";

const ranDrift = (behind: ReadDriftEntry[]) =>
  driftViewModel({ data: { behind }, isError: false });

const drift = (state: { data?: DriftResponse; isError?: boolean }) =>
  driftViewModel({ data: state.data, isError: state.isError ?? false });

const pair = (name: string): ReadDriftEntry => ({
  name,
  current: "v1.0.0",
  latest: "v1.1.0",
  reading: "behind",
});

// Spread this so the targets stay focused on what the count reads.
const paneFields: Pick<DeploymentTarget, "label" | "target" | "pending"> & {
  primitives: [];
} = {
  label: "",
  target: { kind: "global" },
  primitives: [],
  pending: undefined,
};

// A cleanly read target with the given names and drift's behind set.
const deployedTarget = (
  names: string[],
  behind: ReadDriftEntry[] = [],
): DeploymentTarget => ({
  ...paneFields,
  deployed: readyView(names),
  drift: ranDrift(behind),
});

// A target following one Harness release. `changedSkills` undefined is the
// comparison that could not be read; `selected` defaults to the deployed set.
const onRelease = (
  names: string[],
  changedSkills: string[] | undefined,
  selected = names.length,
  absentSkills: string[] = [],
): DeploymentTarget => {
  const releaseHead: ReleaseHead = {
    release: "v0.3.2",
    latestRelease: "v0.3.4",
    changed: changedSkills?.length ?? null,
    ...(changedSkills ? { changedSkills, absentSkills } : {}),
    selected,
    comparedAt: "2026-09-12T10:00:00.000Z",
  };
  return {
    ...paneFields,
    deployed: readyView(names),
    drift: driftViewModel(
      { data: { behind: [] }, isError: false },
      releaseHead,
    ),
    releaseHead,
  };
};

describe("rollUpDeployment — target count", () => {
  it("counts every target the skill is deployed to", () => {
    const targets = [
      deployedTarget(["tdd", "caveman"]),
      deployedTarget(["tdd"]),
      deployedTarget(["research"]),
    ];
    expect(rollUpDeployment("tdd", targets).targetCount).toBe(2);
  });

  it("counts zero when the skill is deployed nowhere", () => {
    const targets = [deployedTarget(["caveman"]), deployedTarget(["research"])];
    expect(rollUpDeployment("tdd", targets).targetCount).toBe(0);
  });

  // The roll-up answers "where is this selected?", so a leftover copy the
  // Selection no longer holds is not a deployed target.
  it("counts the Selection, not what is left on disk", () => {
    const target: DeploymentTarget = {
      ...paneFields,
      deployed: readyView(["tdd", "leftover"]),
      drift: ranDrift([]),
      releaseHead: {
        release: "v0.3.2",
        latestRelease: "v0.3.2",
        changed: 0,
        changedSkills: [],
        selection: ["tdd"],
        selected: 1,
        comparedAt: "2026-09-12T10:00:00.000Z",
      },
    };

    expect(rollUpDeployment("tdd", [target]).targetCount).toBe(1);
    expect(rollUpDeployment("leftover", [target]).targetCount).toBe(0);
  });

  it("does not count a target whose deploy-state has not resolved yet", () => {
    const targets: DeploymentTarget[] = [
      {
        ...paneFields,
        deployed: { status: "pending" },
        drift: ranDrift([]),
      },
      deployedTarget(["tdd"]),
    ];
    expect(rollUpDeployment("tdd", targets).targetCount).toBe(1);
  });

  it("does not count a target whose deploy-state could not be read", () => {
    const targets: DeploymentTarget[] = [
      {
        ...paneFields,
        deployed: { status: "unknown" },
        drift: ranDrift([]),
      },
      deployedTarget(["tdd"]),
    ];
    expect(rollUpDeployment("tdd", targets).targetCount).toBe(1);
  });
});

describe("rollUpDeployment — pending keeps a zero reach honest", () => {
  it("flags the roll-up pending while a target's deploy-state is still loading", () => {
    // A 0 count while any local read is in flight is unconfirmed, not "deployed
    // nowhere".
    const targets: DeploymentTarget[] = [
      {
        ...paneFields,
        deployed: { status: "pending" },
        drift: ranDrift([]),
      },
      deployedTarget(["caveman"]),
    ];
    expect(rollUpDeployment("tdd", targets).pending).toBe(true);
  });

  it("is not pending once every target's deploy-state has resolved", () => {
    const targets = [deployedTarget(["caveman"]), deployedTarget(["research"])];
    expect(rollUpDeployment("tdd", targets).pending).toBe(false);
  });

  it("flags the roll-up unreadable when a target's deploy-state read failed", () => {
    // A failed read leaves the reach unconfirmed, as a still-loading read does.
    const targets: DeploymentTarget[] = [
      {
        ...paneFields,
        deployed: { status: "unknown" },
        drift: ranDrift([]),
      },
      deployedTarget(["caveman"]),
    ];
    expect(rollUpDeployment("tdd", targets).unreadable).toBe(true);
  });

  it("is not unreadable when every deploy-state read resolved cleanly", () => {
    const targets = [deployedTarget(["caveman"]), deployedTarget(["research"])];
    expect(rollUpDeployment("tdd", targets).unreadable).toBe(false);
  });
});

describe("rollUpDeployment — behind count", () => {
  it("counts targets where the deployed skill is confirmed behind", () => {
    const targets = [
      deployedTarget(["tdd"], [pair("tdd")]),
      deployedTarget(["tdd"], [pair("tdd")]),
      deployedTarget(["tdd"], []),
    ];
    expect(rollUpDeployment("tdd", targets).behindCount).toBe(2);
  });

  // The count is moved skills only, and never the unknown bucket: the check
  // answered.
  it("counts a skill that only lags a tag as neither behind nor unknown", () => {
    const lagging: ReadDriftEntry = { ...pair("tdd"), reading: "older-tag" };
    const rollup = rollUpDeployment("tdd", [
      deployedTarget(["tdd"], [lagging]),
    ]);

    expect(rollup.behindCount).toBe(0);
    expect(rollup.unknownCount).toBe(0);
    expect(rollup.targetCount).toBe(1);
  });

  it("does not count a behind name that is not deployed at that target", () => {
    // An orphan-behind (named by drift, not deployed here) must not inflate the chip.
    const targets = [deployedTarget(["caveman"], [pair("tdd")])];
    expect(rollUpDeployment("tdd", targets).behindCount).toBe(0);
  });
});

// One release per target: the mark speaks about this skill's own content at
// the newest release, never about the target being behind (#956).
describe("rollUpDeployment — behind count under one release", () => {
  it("counts a target whose release changed this skill's content", () => {
    const targets = [onRelease(["tdd", "grill"], ["tdd"])];

    expect(rollUpDeployment("tdd", targets).behindCount).toBe(1);
  });

  it("leaves a behind target alone where this skill's content did not change", () => {
    const rollup = rollUpDeployment("grill", [
      onRelease(["tdd", "grill"], ["tdd"]),
    ]);

    expect(rollup.behindCount).toBe(0);
    expect(rollup.unknownCount).toBe(0);
    expect(rollup.targetCount).toBe(1);
  });

  it("counts a target whose newest release lacks this skill", () => {
    const rollup = rollUpDeployment("tdd", [
      onRelease(["tdd"], ["tdd"], 1, ["tdd"]),
    ]);

    expect(rollup.behindCount).toBe(1);
    expect(rollup.newerReleaseCount).toBe(1);
  });

  it("counts a target whose comparison could not be read as unknown, never behind", () => {
    const rollup = rollUpDeployment("tdd", [onRelease(["tdd"], undefined)]);

    expect(rollup.behindCount).toBe(0);
    expect(rollup.unknownCount).toBe(1);
  });

  it("counts a skill the target selected but never deployed nowhere", () => {
    // The selection may name more than the record's files hold while an
    // operation is unfinished; the reach counts files, never intent (#956).
    const target = onRelease(["grill"], ["tdd", "grill"], 2);

    expect(rollUpDeployment("tdd", [target]).targetCount).toBe(0);
  });
});

describe("rollUpDeployment — unknown count (?) keeps J04 honesty", () => {
  it("counts a deployed target whose check could not run", () => {
    const targets: DeploymentTarget[] = [
      {
        ...paneFields,
        deployed: readyView(["tdd"]),
        drift: drift({ data: { ok: false } }),
      },
    ];
    expect(rollUpDeployment("tdd", targets).unknownCount).toBe(1);
  });

  it("counts a deployed target whose source could not be reached (unverified)", () => {
    const targets: DeploymentTarget[] = [
      {
        ...paneFields,
        deployed: readyView(["tdd"]),
        drift: drift({ data: { ok: false, reason: "unverified" } }),
      },
    ];
    expect(rollUpDeployment("tdd", targets).unknownCount).toBe(1);
  });

  it("does not count a still-loading check as unknown — pending is not 'could not run'", () => {
    const targets: DeploymentTarget[] = [
      {
        ...paneFields,
        deployed: readyView(["tdd"]),
        drift: drift({ data: undefined }),
      },
    ];
    expect(rollUpDeployment("tdd", targets).unknownCount).toBe(0);
  });

  it("flags checking while a deployed target's drift check is still running", () => {
    // Deploy-state can resolve before the drift check; a no-marks row must not
    // read as confirmed up to date while a check is in flight (#272).
    const targets: DeploymentTarget[] = [
      {
        ...paneFields,
        deployed: readyView(["tdd"]),
        drift: drift({ data: undefined }),
      },
    ];
    expect(rollUpDeployment("tdd", targets).checking).toBe(true);
  });

  it("is not checking once every deployed target's drift check has run", () => {
    expect(
      rollUpDeployment("tdd", [deployedTarget(["tdd"], [])]).checking,
    ).toBe(false);
  });

  it("never counts an up-to-date target as behind or unknown", () => {
    const rollup = rollUpDeployment("tdd", [deployedTarget(["tdd"], [])]);
    expect(rollup.behindCount).toBe(0);
    expect(rollup.unknownCount).toBe(0);
    expect(rollup.targetCount).toBe(1);
  });
});

describe("rollUpDeployment — local edits", () => {
  // A behind release with an edited copy: the copy holds work an update would
  // discard, so it counts once, as Local edits.
  it("counts an edited copy as Local edits, never as behind or clean", () => {
    const edited: DeploymentTarget = {
      ...onRelease(["tdd"], ["tdd"]),
      primitives: [
        { type: "skill", name: "tdd", version: "v0.3.2", copy: "local-edits" },
      ],
    };
    const rollup = rollUpDeployment("tdd", [edited, onRelease(["tdd"], [])]);
    expect(rollup.localEditsCount).toBe(1);
    expect(rollup.behindCount).toBe(0);
    expect(rollup.targetCount).toBe(2);
  });
});

describe("rollUpDeployment — edits in the Harness", () => {
  it("counts a copy the Harness holds apart, never as Local edits or behind", () => {
    const held: DeploymentTarget = {
      ...onRelease(["tdd"], ["tdd"]),
      primitives: [
        {
          type: "skill",
          name: "tdd",
          version: "v0.3.2",
          copy: "edits-in-harness",
        },
      ],
    };
    const rollup = rollUpDeployment("tdd", [held, onRelease(["tdd"], [])]);
    expect(rollup.editsInHarnessCount).toBe(1);
    expect(rollup.localEditsCount).toBe(0);
    expect(rollup.behindCount).toBe(0);
    expect(rollup.targetCount).toBe(2);
  });
});
