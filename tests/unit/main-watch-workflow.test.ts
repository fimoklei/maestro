import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MACOS_SUITE, WINDOWS_SUITE } from "../helpers/github-main";

const workflow = readFileSync(".github/workflows/main-watch.yml", "utf8");
const [head = "", job = ""] = workflow.split("\njobs:\n");

describe("the main-watch workflow", () => {
  it("starts when the Windows or macOS suite of main completes and every 3 hours, and on nothing else", () => {
    const names = [WINDOWS_SUITE, MACOS_SUITE].map(
      (file) =>
        readFileSync(`.github/workflows/${file}`, "utf8").match(
          /^name: (.+)$/m,
        )?.[1],
    );

    expect(head).toMatch(
      /\non:\n {2}workflow_run:\n {4}workflows:\n(?: {6}- .+\n)+ {4}types: \[completed\]\n {4}branches: \[main\]\n {2}schedule:\n {4}- cron: "\d+ \*\/3 \* \* \*"\n\n/,
    );
    expect(
      [...head.matchAll(/^ {6}- (.+)$/gm)].map(([, name]) => name),
    ).toEqual(names);
  });

  it("runs only the code of main, and takes nothing from the run that started it", () => {
    expect(job.match(/actions\/checkout@/g)).toHaveLength(1);
    expect(job).toMatch(
      /actions\/checkout@.+\n {8}with:\n {10}ref: main\n {10}persist-credentials: false\n/,
    );
    expect(workflow).not.toMatch(/download-artifact|secrets\./);
    expect(workflow.match(/github\.event\.[\w.]+/g)).toEqual([
      "github.event.workflow_run.run_attempt",
    ]);
  });

  it("may write issues and start runs again, and nothing else", () => {
    expect(head).toMatch(/\npermissions:\n {2}contents: read$/m);
    expect(job).toMatch(
      /\n {4}permissions:\n {6}actions: write\n {6}checks: read\n {6}contents: read\n {6}issues: write\n {6}pull-requests: read\n {4}steps:/,
    );
    expect(workflow.match(/: write/g)).toHaveLength(2);
  });

  it("runs one at a time, so two passes never open two issues", () => {
    expect(head).toMatch(
      /\nconcurrency:\n {2}group: main-watch\n {2}cancel-in-progress: false$/m,
    );
  });

  it("starts a run again at once after its first attempt, and after that only on the schedule", () => {
    expect(job).toContain(
      "START_AGAIN: $" +
        "{{ github.event_name == 'schedule' || github.event.workflow_run.run_attempt == 1 }}\n",
    );
    expect(job).toMatch(/run: node scripts\/main-watch\.mjs\n$/);
  });
});
