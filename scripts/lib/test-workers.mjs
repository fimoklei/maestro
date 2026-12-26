// How many workers a test run may use. Several agents run tests at once, so
// on battery power each run takes fewer cores (#1610).

import { execFileSync } from "node:child_process";
import { availableParallelism } from "node:os";
import { currentSlotCount } from "./test-slots.mjs";

const BATTERY_CAP = 4;

/** The macOS power report; its first line names the power source. */
const readPmset = () =>
  execFileSync("/usr/bin/pmset", ["-g", "batt"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: 2_000,
  });

/** Undefined keeps vitest's default: on mains power, in CI, or when unread. */
export function testMaxWorkers({
  env,
  platform,
  cores,
  slots,
  readPowerSource,
}) {
  if (env.CI) return undefined;
  if (platform === "win32") return Math.max(1, Math.floor(cores / slots));
  if (platform !== "darwin") return undefined;
  try {
    return readPowerSource().includes("'Battery Power'")
      ? BATTERY_CAP
      : undefined;
  } catch {
    return undefined;
  }
}

/** The cap for this machine now; every vitest config file must apply it. */
export const currentMaxWorkers = () =>
  testMaxWorkers({
    env: process.env,
    platform: process.platform,
    cores: availableParallelism(),
    slots: currentSlotCount(),
    readPowerSource: readPmset,
  });
