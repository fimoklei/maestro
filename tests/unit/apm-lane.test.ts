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
    "scripts/apm-refresh.mjs",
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
  const jobs = new Map<string, string>(
    [
      ...workflow.matchAll(
        /\n {2}([a-z-]+):\n([\s\S]*?)(?=\n {2}[a-z-]+:\n|$)/g,
      ),
    ].map(([, name = "", body = ""]) => [name, body]),
  );
  const apmJob = jobs.get("apm");
  const fixturesJob = jobs.get("apm-fixtures") ?? "";
  const token =
    /secrets\.|github\.token|GITHUB_TOKEN|GH_TOKEN|GITHUB_APM_PAT|: write/;

  it("runs apm in a job that names no secret and no token", () => {
    expect(apmJob).not.toMatch(token);
  });

  it("runs apm in no job that holds a token", () => {
    for (const body of jobs.values()) {
      if (token.test(body))
        expect(body).not.toMatch(
          /apm:gate|aka\.ms\/apm|run-apm-canary|setup\n/,
        );
    }
  });

  it("keeps the workflow's default token read-only", () => {
    expect(workflow).toMatch(/\npermissions:\n {2}contents: read\n\n/);
  });

  it("commits the refreshed fixtures only to a Renovate bump, and only when they changed", () => {
    expect(fixturesJob).toContain(
      "github.event.pull_request.user.login == 'renovate[bot]'",
    );
    expect(fixturesJob).toContain("node scripts/apm-refresh.mjs");
    expect(fixturesJob).toContain("git diff --cached --quiet");
  });

  it("starts CI on the head that the fixture commit made", () => {
    expect(workflow).toMatch(
      /\non:\n {2}pull_request:\n {2}workflow_dispatch:\n/,
    );
    expect(fixturesJob).toContain('--ref "$HEAD_REF"');
  });

  it("reports verify only after the fixtures are committed", () => {
    expect(jobs.get("verify")).toContain(
      "needs: [checks, test, apm-scope, apm, apm-fixtures]",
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
