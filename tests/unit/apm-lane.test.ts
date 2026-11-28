import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apmLegs, touchesApm } from "../../scripts/apm-lane.mjs";

describe("touchesApm", () => {
  it.each([
    "apm-range.json",
    "packages/core/src/deploy/apm-cli-driver.ts",
    "packages/core/src/lockfile/parse.ts",
    "tests/fixtures/apm-install-ok.txt",
    "tests/integration/apm-canary.test.ts",
    "docs/apm-behavior.md",
    "scripts/apm-gate.mjs",
    "scripts/capture-apm-fixtures.mjs",
  ])("runs the apm lane for %s", (path) => {
    expect(touchesApm(["README.md", path])).toBe(true);
  });

  it("skips the apm lane for web-only changes", () => {
    expect(
      touchesApm([
        "packages/web/src/app.tsx",
        "packages/web/src/app.test.tsx",
        "docs/apm-upgrade-notes.md",
      ]),
    ).toBe(false);
  });
});

describe("the CI workflow", () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const apmJob = /\n {2}apm:\n([\s\S]*?)(?=\n {2}[a-z-]+:\n|$)/.exec(
    workflow,
  )?.[1];

  it("names no secret and no token", () => {
    expect(workflow).not.toMatch(
      /secrets\.|github\.token|GITHUB_TOKEN|GH_TOKEN|GITHUB_APM_PAT/,
    );
  });

  it("runs the apm gate in a checkout that keeps no credential", () => {
    expect(apmJob).toContain('pnpm apm:gate --role "$APM_ROLE"');
    expect(apmJob).toContain("persist-credentials: false");
  });

  it("uploads each leg's gate result for the jobs that run no apm", () => {
    expect(apmJob).toContain("name: apm-gate-$" + "{{ matrix.version }}");
    expect(apmJob).toContain("path: .logs/apm-gate/result.json");
  });

  it("fetches main, which the gate compares each capture against", () => {
    expect(apmJob).toContain("+refs/heads/main:refs/remotes/origin/main");
  });
});

describe("apmLegs", () => {
  it("gives one leg for the floor and one for the ceiling", () => {
    expect(apmLegs({ floor: "0.38.1", ceiling: "0.39.1" })).toEqual([
      { name: "floor 0.38.1", version: "0.38.1", role: "floor" },
      { name: "ceiling 0.39.1", version: "0.39.1", role: "ceiling" },
    ]);
  });

  it("gives one leg when the floor is the ceiling", () => {
    expect(apmLegs({ floor: "0.39.1", ceiling: "0.39.1" })).toEqual([
      {
        name: "floor and ceiling 0.39.1",
        version: "0.39.1",
        role: "ceiling",
      },
    ]);
  });
});
