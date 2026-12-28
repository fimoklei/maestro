import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/full-suite.yml", "utf8");
const [head = "", jobs = ""] = workflow.split("\njobs:\n");
const [windows = "", macos = ""] = jobs.split("\n  macos:\n");
const windowsRuns = [...windows.matchAll(/args: (.+)/g)].map(
  ([, args]) => args,
);

describe("the full-suite workflow", () => {
  it("runs after each merge to main and on request, and on nothing else", () => {
    expect(head).toMatch(
      /\non:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n\n/,
    );
  });

  it("lets every merge keep its own run", () => {
    expect(workflow).not.toMatch(/concurrency:/);
  });

  it("runs the tests with a read-only token and names no secret", () => {
    expect(head).toMatch(/\npermissions:\n {2}contents: read$/m);
    expect(jobs).not.toMatch(/permissions:|github\.token/);
    expect(workflow).not.toContain("secrets.");
    expect(jobs.match(/actions\/checkout@/g)).toHaveLength(2);
    expect(jobs.match(/persist-credentials: false/g)).toHaveLength(2);
  });

  it("runs every test lane on Windows, split over parallel jobs", () => {
    expect(windows).toContain("runs-on: windows-latest");
    expect(windows).toContain("fail-fast: false");
    expect(windows).toContain("run: pnpm test $" + "{{ matrix.args }}\n");
    expect(windowsRuns).toEqual([
      "--project core --project integration",
      "--project web --shard 1/3",
      "--project web --shard 2/3",
      "--project web --shard 3/3",
      "--project git --shard 1/4",
      "--project git --shard 2/4",
      "--project git --shard 3/4",
      "--project git --shard 4/4",
    ]);
  });

  it("runs the whole suite in one macOS job", () => {
    expect(macos).toContain("runs-on: macos-latest");
    expect(macos).toMatch(/run: pnpm test\n/);
    expect(macos).not.toContain("matrix");
  });

  it("runs the tests in a step called Test, by which main:state tells a failed test from no result", () => {
    expect(jobs.match(/- name: Test\n {8}run: pnpm test/g)).toHaveLength(2);
  });

  it("reports a failing part as a failure", () => {
    expect(jobs).not.toMatch(/\bif:/);
    expect(jobs).not.toContain("continue-on-error");
  });

  it("has no job besides the tests", () => {
    expect(jobs.match(/^ {2}[a-z-]+:$/gm)).toEqual(["  windows:", "  macos:"]);
  });
});
