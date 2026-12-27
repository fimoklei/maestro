import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  cannedPullRead,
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

const branchRead = (...branches: string[]) => [
  "api",
  "graphql",
  "-f",
  "query=query($owner: String!) { repository { b0: pullRequests { nodes { number } } } }",
  "-f",
  "owner=fimoklei",
  "-f",
  "name=maestro-fixture-harness",
  ...branches.flatMap((branch, index) => ["-f", `b${index}=${branch}`]),
];

describe("cannedPullRead", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "smoke-gh-"));
  const pulls = ghPullsPath(sandbox);
  writeFileSync(
    pulls,
    JSON.stringify([
      { number: 45, headRefName: "maestro/commit-message" },
      { number: 46, headRefName: "maestro/tdd" },
    ]),
  );

  it("answers each branch asked with the requests a scenario wrote for it", () => {
    const answer = cannedPullRead(
      branchRead("maestro/tdd", "maestro/research"),
      pulls,
    );

    expect(JSON.parse(answer ?? "null")).toEqual({
      data: {
        repository: {
          b0: {
            pageInfo: { hasNextPage: false },
            nodes: [{ number: 46, headRefName: "maestro/tdd" }],
          },
          b1: { pageInfo: { hasNextPage: false }, nodes: [] },
        },
      },
    });
  });

  it.each([
    [branchRead("maestro/tdd"), join(sandbox, "absent.json")],
    [branchRead("maestro/tdd"), undefined],
    [["api", "user"], pulls],
    [["pr", "list"], pulls],
  ])("leaves gh %j to the real gh", (args, file) => {
    expect(cannedPullRead(args, file)).toBeNull();
  });
});

describe("smoke-gh command", () => {
  const run = (args: string[]) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: "utf8",
      env: { ...process.env, MAESTRO_SMOKE_REAL_GH: process.execPath },
    });

  it("exits 1 on a write and names it", () => {
    const result = run(["pr", "create", "--title", "x"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("gh pr create stops in the sandbox");
  });

  it("prints the canned pull requests instead of asking GitHub", () => {
    const sandbox = mkdtempSync(join(tmpdir(), "smoke-gh-"));
    writeFileSync(
      ghPullsPath(sandbox),
      '[{"number":45,"headRefName":"maestro/tdd"}]',
    );
    const result = spawnSync(
      process.execPath,
      [SCRIPT, ...branchRead("maestro/tdd")],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          MAESTRO_SMOKE_REAL_GH: "no-such-gh",
          MAESTRO_SMOKE_GH_PULLS: ghPullsPath(sandbox),
        },
      },
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      data: { repository: { b0: { nodes: [{ number: 45 }] } } },
    });
  });

  it("hands a read to the real gh and keeps its exit code", () => {
    const folder = mkdtempSync(join(tmpdir(), "smoke-gh-"));
    writeFileSync(
      join(folder, "pr"),
      'process.exit(process.argv[2] === "list" ? 7 : 1);\n',
    );

    const result = spawnSync(process.execPath, [SCRIPT, "pr", "list"], {
      cwd: folder,
      env: { ...process.env, MAESTRO_SMOKE_REAL_GH: process.execPath },
    });

    expect(result.status).toBe(7);
  });
});
