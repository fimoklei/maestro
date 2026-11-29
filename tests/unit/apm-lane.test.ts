import { describe, expect, it } from "vitest";
import { apmLegs, scopePull, touchesApm } from "../../scripts/apm-lane.mjs";

describe("touchesApm", () => {
  const patterns = [
    "apm-range.json",
    "packages/core/src/deploy/**",
    "tests/fixtures/apm*",
  ];

  it.each([
    "apm-range.json",
    "packages/core/src/deploy/apm-cli-driver.ts",
    "tests/fixtures/apm-install-ok.txt",
  ])("runs the apm lane for %s", (path) => {
    expect(touchesApm(["README.md", path], patterns)).toBe(true);
  });

  it("skips the apm lane for paths no pattern matches", () => {
    expect(
      touchesApm(
        [
          "packages/web/src/app.tsx",
          "packages/core/src/deploy-state/read.ts",
          "docs/apm-upgrade-notes.md",
        ],
        patterns,
      ),
    ).toBe(false);
  });
});

describe("scopePull", () => {
  const repo = "fimoklei/maestro";
  const pull = (number: number, fullName: string) => ({
    number,
    user: { login: "renovate[bot]" },
    head: { repo: { full_name: fullName } },
  });

  it("takes a pull request run's own pull request when its branch lives in this repo", () => {
    expect(
      scopePull({
        eventName: "pull_request",
        event: { pull_request: pull(12, repo) },
        pulls: [],
        repo,
      }),
    ).toEqual({ number: 12, author: "renovate[bot]" });
  });

  it("gives no pull request for a branch from a fork", () => {
    expect(
      scopePull({
        eventName: "pull_request",
        event: { pull_request: pull(12, "someone/maestro") },
        pulls: [],
        repo,
      }),
    ).toBeNull();
  });

  it("finds a dispatched run's pull request from its branch, ignoring forks", () => {
    expect(
      scopePull({
        eventName: "workflow_dispatch",
        event: {},
        pulls: [pull(3, "someone/maestro"), pull(14, repo)],
        repo,
      }),
    ).toEqual({ number: 14, author: "renovate[bot]" });
  });

  it("refuses a dispatched run whose branch has no open pull request", () => {
    expect(() =>
      scopePull({
        eventName: "workflow_dispatch",
        event: {},
        pulls: [pull(3, "someone/maestro")],
        repo,
      }),
    ).toThrow("a dispatched run needs one open pull request for its branch");
  });

  it("refuses a pull request run whose event names no pull request", () => {
    expect(() =>
      scopePull({ eventName: "pull_request", event: {}, pulls: [], repo }),
    ).toThrow("unexpected pull request shape");
  });

  it("refuses a pull request whose number is not a number", () => {
    expect(() =>
      scopePull({
        eventName: "pull_request",
        event: { pull_request: { ...pull(12, repo), number: "12" } },
        pulls: [],
        repo,
      }),
    ).toThrow("unexpected pull request shape");
  });

  it("refuses a dispatched run's pull request whose author has no login", () => {
    expect(() =>
      scopePull({
        eventName: "workflow_dispatch",
        event: {},
        pulls: [{ ...pull(14, repo), user: { login: 7 } }],
        repo,
      }),
    ).toThrow("unexpected pull request shape");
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
