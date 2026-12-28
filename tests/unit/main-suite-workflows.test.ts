import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MACOS_SUITE,
  SHARED_SUITE,
  WINDOWS_SUITE,
} from "../helpers/github-main";

const read = (file: string) => {
  const text = readFileSync(`.github/workflows/${file}`, "utf8");
  const [head = "", jobs = ""] = text.split("\njobs:\n");
  return { text, head, jobs };
};
const windows = read(WINDOWS_SUITE);
const macos = read(MACOS_SUITE);
const [lanes = "", gitLane = ""] = windows.jobs.split("\n  windows-git:\n");

describe.each([
  ["windows", windows, 2],
  ["macos", macos, 1],
])("the %s suite workflow", (system, { text, head, jobs }, jobCount) => {
  it("runs after a merge to main and on request, and on nothing else", () => {
    expect(head).toMatch(
      /\non:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n\n/,
    );
  });

  it("runs one at a time per branch, and a newer merge never cancels a run in progress", () => {
    expect(head).toContain(
      `\nconcurrency:\n  group: ${system}-suite-$` +
        "{{ github.ref }}\n  cancel-in-progress: false\n",
    );
    expect(jobs).not.toContain("concurrency:");
  });

  it("runs the tests with a read-only token and names no secret", () => {
    expect(head).toMatch(/\npermissions:\n {2}contents: read$/m);
    expect(jobs).not.toMatch(/permissions:|github\.token/);
    expect(text).not.toContain("secrets.");
    expect(jobs.match(/actions\/checkout@/g)).toHaveLength(jobCount);
    expect(jobs.match(/persist-credentials: false/g)).toHaveLength(jobCount);
  });

  it("runs the tests in a step called Test, by which main:state tells a failed test from no result", () => {
    expect(jobs.match(/- name: Test\n {8}run: pnpm test/g)).toHaveLength(
      jobCount,
    );
  });

  it("reports a failing part as a failure", () => {
    expect(jobs).not.toMatch(/\bif:/);
    expect(jobs).not.toContain("continue-on-error");
  });
});

describe("the test lanes after a merge", () => {
  it("all run on Windows, split over parallel jobs", () => {
    expect(windows.jobs.match(/runs-on: windows-latest/g)).toHaveLength(2);
    expect(windows.jobs.match(/fail-fast: false/g)).toHaveLength(2);
    expect(lanes).toContain("    name: windows ($" + "{{ matrix.name }})\n");
    expect(lanes).toContain("run: pnpm test $" + "{{ matrix.args }}\n");
    expect([...lanes.matchAll(/args: (.+)/g)].map(([, args]) => args)).toEqual([
      "--project core --project integration",
      "--project web --shard 1/3",
      "--project web --shard 2/3",
      "--project web --shard 3/3",
    ]);
    expect(gitLane).toContain(
      "    name: windows (git $" + "{{ matrix.shard }})\n",
    );
    expect(gitLane).toContain("        shard: [1/4, 2/4, 3/4, 4/4]\n");
    expect(gitLane).toContain(
      "run: pnpm test --project git --shard $" + "{{ matrix.shard }}\n",
    );
  });

  it("use the work drive for the temporary files of the git lane on Windows, as before the merge", () => {
    const step = (text: string) =>
      text.match(/ {6}- name: Use the work drive[\s\S]+?\n\n/)?.[0];

    expect(step(gitLane)).toBeDefined();
    expect(step(gitLane)).toBe(step(read("ci.yml").jobs));
  });

  it("all run in one macOS job", () => {
    expect(macos.jobs).toContain("runs-on: macos-latest");
    expect(macos.jobs).toMatch(/run: pnpm test\n/);
    expect(macos.jobs).not.toContain("matrix");
  });

  it("have no other job beside them, and no workflow that both systems share", () => {
    const jobNames = (jobs: string) => jobs.match(/^ {2}[a-z-]+:$/gm);

    expect(jobNames(windows.jobs)).toEqual(["  windows:", "  windows-git:"]);
    expect(jobNames(macos.jobs)).toEqual(["  macos:"]);
    expect(existsSync(`.github/workflows/${SHARED_SUITE}`)).toBe(false);
  });
});
