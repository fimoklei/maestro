import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);
const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const gitTests = readdirSync(`${repoRoot}tests/git`).filter((name) =>
  name.endsWith(".test.ts"),
);
const seconds: Record<string, number> = JSON.parse(
  readFileSync(`${repoRoot}tests/git/file-times.json`, "utf8"),
);

async function listed(...args: string[]): Promise<string[]> {
  const { stdout } = await run(
    process.execPath,
    ["node_modules/vitest/vitest.mjs", "list", "--filesOnly", ...args],
    { cwd: repoRoot, env: { ...process.env, NO_COLOR: "1" } },
  );
  return stdout
    .split(/\r?\n/)
    .filter((line) => /\.test\.tsx?$/.test(line))
    .map((line) => line.replace(/^\[[^\]]+\] /, ""));
}

const projects = (lanes: string[]) =>
  lanes.flatMap((lane) => ["--project", lane]);

const shards = (lanes: string[], count: number) =>
  Promise.all(
    Array.from({ length: count }, (_, index) =>
      listed(...projects(lanes), "--shard", `${index + 1}/${count}`),
    ),
  );

describe.each([
  ["after a merge", 4],
  ["for a pull request", 6],
])("the split of the git lane over the jobs %s", (_when, count) => {
  let gitJobs: string[][];

  beforeAll(async () => {
    gitJobs = await shards(["git"], count);
  });

  it("runs every git test file in exactly one job", () => {
    expect(
      gitJobs
        .flat()
        .map((path) => basename(path))
        .sort(),
    ).toEqual([...gitTests].sort());
  });

  it("gives each git job about the same measured time", () => {
    const totals = gitJobs.map((files) =>
      files.reduce((sum, path) => sum + (seconds[basename(path)] ?? 0), 0),
    );

    expect(Math.max(...totals)).toBeLessThan(Math.min(...totals) * 1.1);
  });
});

describe("the split of a test lane over parallel jobs", () => {
  it("keeps a measured time only for a git test file that exists", () => {
    expect(
      Object.keys(seconds).filter((name) => !gitTests.includes(name)),
    ).toEqual([]);
  });

  it.each([
    [["web"], 3],
    [["core", "integration"], 2],
  ])("runs every %j test file in exactly one job", async (lanes, count) => {
    const whole = await listed(...projects(lanes));
    const split = await shards(lanes, count);

    expect(whole.length).toBeGreaterThan(0);
    expect(split.flat().sort()).toEqual(whole.sort());
  });
});
