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

describe.each([
  ["windows", windows],
  ["macos", macos],
])("the %s suite workflow", (system, { text, head, jobs }) => {
  it("runs on request and on nothing else, so a merge starts no tests", () => {
    expect(head).toMatch(/\non:\n {2}workflow_dispatch:\n\n/);
  });

  it("runs one at a time per branch, and a newer request never cancels a run in progress", () => {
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
    expect(jobs.match(/actions\/checkout@/g)).toHaveLength(1);
    expect(jobs.match(/persist-credentials: false/g)).toHaveLength(1);
  });

  it("runs the tests in a step called Test, by which main:state tells a failed test from no result", () => {
    expect(jobs.match(/- name: Test\n {8}run: pnpm test/g)).toHaveLength(1);
  });

  it("reports a failing part as a failure", () => {
    expect(jobs).not.toMatch(/\bif:/);
    expect(jobs).not.toContain("continue-on-error");
  });
});

describe("the test lanes the suites run", () => {
  it("are the web lane on Windows, split over parallel jobs, because the pull request leaves it out", () => {
    expect(windows.jobs).toContain("runs-on: windows-latest");
    expect(windows.jobs).toContain("fail-fast: false");
    expect(windows.jobs).toContain(
      "    name: windows (web $" + "{{ matrix.shard }})\n",
    );
    expect(windows.jobs).toContain("        shard: [1/3, 2/3, 3/3]\n");
    expect(windows.jobs).toContain(
      "run: pnpm test --project web --shard $" + "{{ matrix.shard }}\n",
    );
  });

  it("are all lanes on macOS, in one job", () => {
    expect(macos.jobs).toContain("runs-on: macos-latest");
    expect(macos.jobs).toMatch(/run: pnpm test\n/);
    expect(macos.jobs).not.toContain("matrix");
  });

  it("have no other job beside them, and no workflow that both systems share", () => {
    const jobNames = (jobs: string) => jobs.match(/^ {2}[a-z-]+:$/gm);

    expect(jobNames(windows.jobs)).toEqual(["  windows:"]);
    expect(jobNames(macos.jobs)).toEqual(["  macos:"]);
    expect(existsSync(`.github/workflows/${SHARED_SUITE}`)).toBe(false);
  });
});
