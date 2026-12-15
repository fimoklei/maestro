import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { capture, sandbox } from "../../scripts/capture-apm-fixtures.mjs";

describe("apm runs", () => {
  const dirs: string[] = [];

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const dir of dirs.splice(0))
      rmSync(dir, { recursive: true, force: true });
  });

  function fakeApm() {
    const dir = mkdtempSync(join(tmpdir(), "fake-apm."));
    dirs.push(dir);
    const log = join(dir, "runs.log");
    writeFileSync(
      join(dir, "apm"),
      `#!/bin/sh\necho "$1 auth-first=\${APM_GITHUB_AUTH_FIRST:-unset} pat=\${GITHUB_APM_PAT:-unset} ci=\${CI:-unset}" >> "${log}"\n`,
    );
    chmodSync(join(dir, "apm"), 0o755);
    vi.stubEnv("PATH", `${dir}${delimiter}${process.env.PATH}`);
    return { dir, runs: () => readFileSync(log, "utf8").trim().split("\n") };
  }

  it("runs setup auth-first and the captured command default, both without a token", async () => {
    const apm = fakeApm();
    vi.stubEnv("APM_GITHUB_AUTH_FIRST", undefined);
    vi.stubEnv("GITHUB_APM_PAT", "tok");
    const box = sandbox(apm.dir);

    await box.apm(["install"]);
    await capture(box, { capture: ["outdated"] }, join(apm.dir, "out.txt"));

    expect(apm.runs()).toEqual([
      "install auth-first=1 pat=unset ci=unset",
      "outdated auth-first=unset pat=unset ci=unset",
    ]);
  });

  it("captures default when the shell sets auth-first", async () => {
    const apm = fakeApm();
    vi.stubEnv("APM_GITHUB_AUTH_FIRST", "1");
    const box = sandbox(apm.dir);

    await capture(box, { capture: ["view"] }, join(apm.dir, "out.txt"));

    expect(apm.runs()).toEqual(["view auth-first=unset pat=unset ci=unset"]);
  });

  it("runs setup and capture outside CI mode when the shell sets CI", async () => {
    const apm = fakeApm();
    vi.stubEnv("CI", "true");
    const box = sandbox(apm.dir);

    await box.apm(["install"]);
    await capture(box, { capture: ["update"] }, join(apm.dir, "out.txt"));

    expect(apm.runs()).toEqual([
      "install auth-first=1 pat=unset ci=unset",
      "update auth-first=unset pat=unset ci=unset",
    ]);
  });

  it("starts each sandbox with apm's daily update check already done", () => {
    const apm = fakeApm();
    const box = sandbox(apm.dir);

    expect(
      existsSync(join(box.home, ".cache", "apm", "last_version_check")),
    ).toBe(true);
  });
});
