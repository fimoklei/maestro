import { describe, expect, it } from "vitest";
import {
  gitLaneMaxWorkers,
  testMaxWorkers,
} from "../../scripts/lib/test-workers.mjs";

const ON_BATTERY = `Now drawing from 'Battery Power'
 -InternalBattery-0 (id=24510563)	95%; discharging; 12:25 remaining present: true
`;

describe("testMaxWorkers", () => {
  it("caps a run at 4 workers on battery power", () => {
    expect(
      testMaxWorkers({
        env: {},
        platform: "darwin",
        cores: 16,
        slots: 2,
        readPowerSource: () => ON_BATTERY,
      }),
    ).toBe(4);
  });

  it("keeps vitest's default on mains power", () => {
    expect(
      testMaxWorkers({
        env: {},
        platform: "darwin",
        cores: 16,
        slots: 2,
        readPowerSource: () => "Now drawing from 'AC Power'\n",
      }),
    ).toBeUndefined();
  });

  it("keeps vitest's default in CI, even on battery power", () => {
    expect(
      testMaxWorkers({
        env: { CI: "true" },
        platform: "darwin",
        cores: 16,
        slots: 2,
        readPowerSource: () => ON_BATTERY,
      }),
    ).toBeUndefined();
  });

  it("keeps vitest's default when the power source cannot be read", () => {
    expect(
      testMaxWorkers({
        env: {},
        platform: "darwin",
        cores: 16,
        slots: 2,
        readPowerSource: () => {
          throw new Error("pmset failed");
        },
      }),
    ).toBeUndefined();
  });

  it("keeps vitest's default off macOS, where pmset does not exist", () => {
    expect(
      testMaxWorkers({
        env: {},
        platform: "linux",
        cores: 16,
        slots: 2,
        readPowerSource: () => ON_BATTERY,
      }),
    ).toBeUndefined();
  });

  it("shares the cores between the test slots on Windows", () => {
    expect(
      testMaxWorkers({
        env: {},
        platform: "win32",
        cores: 16,
        slots: 2,
        readPowerSource: () => "",
      }),
    ).toBe(8);
  });

  it("keeps one worker on Windows when there are more slots than cores", () => {
    expect(
      testMaxWorkers({
        env: {},
        platform: "win32",
        cores: 2,
        slots: 4,
        readPowerSource: () => "",
      }),
    ).toBe(1);
  });

  it("keeps vitest's default in CI on Windows", () => {
    expect(
      testMaxWorkers({
        env: { CI: "true" },
        platform: "win32",
        cores: 16,
        slots: 2,
        readPowerSource: () => "",
      }),
    ).toBeUndefined();
  });
});

describe("gitLaneMaxWorkers", () => {
  const onWindows = {
    env: {},
    platform: "win32",
    cores: 16,
    slots: 1,
    readPowerSource: () => "",
  } as const;

  it("stops at 8 workers on Windows when a run may use more", () => {
    expect(gitLaneMaxWorkers(onWindows)).toBe(8);
  });

  it("follows the run's own cap on Windows when that is lower", () => {
    expect(gitLaneMaxWorkers({ ...onWindows, slots: 4 })).toBe(4);
  });

  it("keeps vitest's default in CI on Windows", () => {
    expect(
      gitLaneMaxWorkers({ ...onWindows, env: { CI: "true" } }),
    ).toBeUndefined();
  });

  it("keeps the battery cap on a Mac", () => {
    expect(
      gitLaneMaxWorkers({
        ...onWindows,
        platform: "darwin",
        readPowerSource: () => ON_BATTERY,
      }),
    ).toBe(4);
  });

  it("keeps vitest's default on a Mac on mains power", () => {
    expect(
      gitLaneMaxWorkers({ ...onWindows, platform: "darwin" }),
    ).toBeUndefined();
  });
});
