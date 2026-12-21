import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/apm-agent.yml", "utf8");
const jobs = new Map<string, string>(
  [
    ...workflow.matchAll(/\n {2}([a-z-]+):\n([\s\S]*?)(?=\n {2}[a-z-]+:\n|$)/g),
  ].map(([, name = "", body = ""]) => [name, body]),
);
const job = (name: string) => jobs.get(name) ?? "";
const step = (jobName: string, stepName: string) =>
  job(jobName)
    .split(/\n {6}- /)
    .find((each) => each.startsWith(`name: ${stepName}\n`)) ?? "";
const githubToken = /github\.token|GITHUB_TOKEN|GH_TOKEN/;

describe("the apm agent workflow", () => {
  it("starts only when a CI run ends, never from a pull request's own code", () => {
    expect(workflow).toMatch(
      /\non:\n {2}workflow_run:\n {4}workflows: \[CI\]\n {4}types: \[completed\]\n/,
    );
    expect(workflow).not.toContain("pull_request_target");
  });

  it("keeps the workflow's default token read-only", () => {
    expect(workflow).toMatch(/\npermissions:\n {2}contents: read\n\n/);
  });

  it("names one secret, the model key, and only in the agent's own step", () => {
    expect(
      [...workflow.matchAll(/secrets\.[A-Z_]+/g)].map(([name]) => name),
    ).toEqual(["secrets.ANTHROPIC_API_KEY"]);
    expect(step("agent", "Adapt")).toContain("secrets.ANTHROPIC_API_KEY");
  });

  it("gives the agent's step no GitHub token and no write permission", () => {
    expect(step("agent", "Adapt")).not.toMatch(githubToken);
    expect(job("agent")).not.toContain(": write");
    expect(job("agent")).not.toMatch(/persist-credentials: true/);
    expect([
      ...job("agent").matchAll(/persist-credentials: false/g),
    ]).toHaveLength(2);
  });

  it("lets the agent read and edit, and run no code that could read its key", () => {
    expect(step("agent", "Adapt")).toContain(
      '--tools "Read,Edit,Write,Glob,Grep"\n          --permission-mode acceptEdits',
    );
    expect(step("agent", "Adapt")).not.toMatch(/Bash|allowedTools/);
    expect(step("agent", "Adapt")).toContain(
      "--restricted\n          --strict-mcp-config\n          --settings '{\"disableAllHooks\":true}'",
    );
    expect(step("agent", "Adapt")).not.toContain("--bare");
    expect(step("agent", "Adapt")).toMatch(/--max-budget-usd \d+/);
  });

  it("checks out only main, never the bump's branch", () => {
    const refs = [...workflow.matchAll(/ref: (.+)/g)].map(([, ref]) => ref);
    expect(new Set(refs)).toEqual(new Set(["main"]));
  });

  it("installs and runs no apm in any job", () => {
    expect(workflow).not.toMatch(
      /aka\.ms\/apm|apm:gate|run-apm-canary|pip install|uv tool install/,
    );
  });

  it("writes only in a job without the model key, through main's scripts, with the agent's work as data", () => {
    const opener = job("open");
    expect(opener).not.toContain("secrets.");
    expect(opener).toMatch(
      /ref: main\n\s+path: base\n\s+persist-credentials: false/,
    );
    expect(opener).toContain("node base/scripts/apm-adapt.mjs open work");
    expect(opener).not.toMatch(/git (commit|push)/);
  });

  it("finds the held bump with main's script and a read-only token", () => {
    expect(job("find")).toMatch(
      /permissions:\n\s+contents: read\n\s+pull-requests: read\n\s+outputs:/,
    );
    expect(job("find")).toContain("node scripts/apm-adapt.mjs find");
  });

  it("keeps the agent's transcript, with the tools it started with, in the handover", () => {
    expect(step("agent", "Adapt")).toMatch(
      /--output-format stream-json\n\s+--verbose\n\s+> "\$RUNNER_TEMP\/handover\/transcript\.jsonl"/,
    );
  });

  it("lists the open apm issues before the agent starts, in a step without the model key", () => {
    const list = step("agent", "List the open issues that name an apm version");
    expect(list).toContain(
      'node base/scripts/apm-adapt.mjs issues "$RUNNER_TEMP/open-issues.md"',
    );
    expect(list).not.toContain("secrets.");
    expect(job("agent").indexOf(list)).toBeLessThan(
      job("agent").indexOf("name: Adapt\n"),
    );
    expect(job("agent")).toMatch(
      /permissions:\n\s+contents: read\n\s+actions: read\n\s+issues: read\n/,
    );
    expect(step("agent", "Adapt")).toContain(
      "ISSUES: $" + "{{ runner.temp }}/open-issues.md",
    );
  });

  it("hands the agent its brief with every placeholder filled", () => {
    expect(step("agent", "Adapt")).toContain(
      'node ../base/scripts/apm-adapt.mjs brief ../base/.github/apm-agent-prompt.md > "$RUNNER_TEMP/brief.md" &&\n          claude -p "$(cat "$RUNNER_TEMP/brief.md")"',
    );
  });
});
