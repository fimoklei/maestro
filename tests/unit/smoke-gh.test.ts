import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  cannedPullList,
  ghPullsPath,
  ghWriteRefusal,
} from "../../scripts/smoke-gh.mjs";

const SCRIPT = join(import.meta.dirname, "../../scripts/smoke-gh.mjs");

describe("ghWriteRefusal", () => {
  it.each([
    ["pr", "create", "--head", "maestro/propose/tdd"],
    ["pr", "edit", "12", "--body", "x"],
    ["pr", "close", "12"],
    ["pr", "reopen", "12"],
    ["pr", "merge", "12"],
  ])("refuses gh %s %s", (...args) => {
    expect(ghWriteRefusal(args)).toBe(
      `[smoke] gh ${args[0]} ${args[1]} stops in the sandbox, so GitHub sees no write.`,
    );
  });

  it.each([
    ["pr", "list", "--json", "number"],
    ["api", "--hostname", "github.com", "user", "--jq", "{login}"],
    ["auth", "token"],
  ])("lets gh %s %s through", (...args) => {
    expect(ghWriteRefusal(args)).toBeNull();
  });
});

describe("cannedPullList", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "smoke-gh-"));
  const pulls = ghPullsPath(sandbox);
  writeFileSync(pulls, "[]\n");

  it("answers gh pr list from the file a scenario wrote", () => {
    expect(cannedPullList(["pr", "list", "--json", "number"], pulls)).toBe(
      "[]\n",
    );
  });

  it.each([
    [["pr", "list"], join(sandbox, "absent.json")],
    [["pr", "list"], undefined],
    [["api", "user"], pulls],
  ])("leaves gh %j to the real gh", (args, file) => {
    expect(cannedPullList(args, file)).toBeNull();
  });
});

describe("smoke-gh command", () => {
  const run = (args: string[]) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: "utf8",
      env: { ...process.env, MAESTRO_SMOKE_REAL_GH: "/usr/bin/true" },
    });

  it("exits 1 on a write and names it", () => {
    const result = run(["pr", "create", "--title", "x"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("gh pr create stops in the sandbox");
  });

  it("prints the canned pull requests instead of asking GitHub", () => {
    const sandbox = mkdtempSync(join(tmpdir(), "smoke-gh-"));
    writeFileSync(ghPullsPath(sandbox), '[{"number":45}]');
    const result = spawnSync(process.execPath, [SCRIPT, "pr", "list"], {
      encoding: "utf8",
      env: {
        ...process.env,
        MAESTRO_SMOKE_REAL_GH: "/usr/bin/false",
        MAESTRO_SMOKE_GH_PULLS: ghPullsPath(sandbox),
      },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('[{"number":45}]');
  });

  it("hands a read to the real gh and keeps its exit code", () => {
    expect(run(["pr", "list"]).status).toBe(0);
  });
});
