import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { capture, sandbox } from "../../scripts/capture-apm-fixtures.mjs";
import { type FakeApmRun, fakeApm } from "../helpers/fake-apm";

const modeOf = ({ command, env }: FakeApmRun) =>
  `${command} auth-first=${env.APM_GITHUB_AUTH_FIRST ?? "unset"} pat=${env.GITHUB_APM_PAT ?? "unset"} ci=${env.CI ?? "unset"}`;

describe("apm runs", () => {
  it("runs setup auth-first and the captured command default, both without a token", async () => {
    const apm = fakeApm();
    vi.stubEnv("APM_GITHUB_AUTH_FIRST", undefined);
    vi.stubEnv("GITHUB_APM_PAT", "tok");
    const box = sandbox(apm.dir);

    await box.apm(["install"]);
    await capture(box, { capture: ["outdated"] }, join(apm.dir, "out.txt"));

    expect(apm.runs().map(modeOf)).toEqual([
      "install auth-first=1 pat=unset ci=unset",
      "outdated auth-first=unset pat=unset ci=unset",
    ]);
  });

  it("captures default when the shell sets auth-first", async () => {
    const apm = fakeApm();
    vi.stubEnv("APM_GITHUB_AUTH_FIRST", "1");
    const box = sandbox(apm.dir);

    await capture(box, { capture: ["view"] }, join(apm.dir, "out.txt"));

    expect(apm.runs().map(modeOf)).toEqual([
      "view auth-first=unset pat=unset ci=unset",
    ]);
  });

  it("runs setup and capture outside CI mode when the shell sets CI", async () => {
    const apm = fakeApm();
    vi.stubEnv("CI", "true");
    const box = sandbox(apm.dir);

    await box.apm(["install"]);
    await capture(box, { capture: ["update"] }, join(apm.dir, "out.txt"));

    expect(apm.runs().map(modeOf)).toEqual([
      "install auth-first=1 pat=unset ci=unset",
      "update auth-first=unset pat=unset ci=unset",
    ]);
  });

  it("gives setup and capture the sandbox home under both names", async () => {
    const apm = fakeApm();
    const box = sandbox(apm.dir);

    await box.apm(["install"]);
    await capture(box, { capture: ["view"] }, join(apm.dir, "out.txt"));

    expect(apm.runs().map(({ env }) => [env.HOME, env.USERPROFILE])).toEqual([
      [box.home, box.home],
      [box.home, box.home],
    ]);
  });

  it("fails when the fake cannot start, and reaches no other apm", async () => {
    const other = fakeApm();
    const apm = fakeApm();
    const box = sandbox(apm.dir);
    rmSync(apm.command);

    await expect(box.apm(["install"])).rejects.toThrow("ENOENT");

    expect([...other.runs(), ...apm.runs()]).toEqual([]);
  });

  it("starts each sandbox with apm's daily update check already done", () => {
    const apm = fakeApm();
    const box = sandbox(apm.dir);

    expect(
      existsSync(join(box.home, ".cache", "apm", "last_version_check")),
    ).toBe(true);
  });
});
