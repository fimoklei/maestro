import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const repo = resolve(import.meta.dirname, "../..");

const { scripts } = JSON.parse(
  readFileSync(join(repo, "package.json"), "utf8"),
) as { scripts: Record<string, string> };

const runs = Object.entries(scripts)
  .filter(([name]) => name.startsWith("typecheck:"))
  .map(([, line]) => line);

const argumentAfter = (flag: string) => (line: string) =>
  line.split(" ").at(line.split(" ").indexOf(flag) + 1);

describe("the typecheck", () => {
  it("covers every package and the tests", () => {
    const projects = execFileSync("git", ["ls-files", "*tsconfig.json"], {
      cwd: repo,
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean);

    expect(projects).toHaveLength(4);
    expect(runs.map(argumentAfter("-p")).sort()).toEqual(projects.sort());
  });

  it("gives every project a cache file of its own", () => {
    const caches = runs.map(argumentAfter("--tsBuildInfoFile"));

    expect(caches).toHaveLength(4);
    expect(new Set(caches).size).toBe(4);
  });
});
