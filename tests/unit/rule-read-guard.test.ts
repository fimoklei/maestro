import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shellReadRules } from "../../scripts/rule-read-guard.mjs";

const run = (input: string) =>
  spawnSync(process.execPath, ["scripts/rule-read-guard.mjs"], {
    encoding: "utf8",
    input,
  });

const call = (command: string) => JSON.stringify({ tool_input: { command } });

describe("a rule file read through the shell", () => {
  it.each([
    ["cat .claude/rules/design.md", [".claude/rules/design.md"]],
    [
      "cd /repo && sed -n 1,80p .claude/rules/copy.md",
      [".claude/rules/copy.md"],
    ],
    [
      "git status; head -40 /c/repo/.claude/rules/a.md .claude/rules/b.md | cut -c1-9",
      ["/c/repo/.claude/rules/a.md", ".claude/rules/b.md"],
    ],
    ["cat .claude/rules/*.md", [".claude/rules/*.md"]],
    [
      'Get-Content "C:\\repo\\.claude\\rules\\design.md"',
      ["C:\\repo\\.claude\\rules\\design.md"],
    ],
    [
      "cat CODING_STANDARDS.md LEARNINGS.md .claude/rules/testing.md",
      ["CODING_STANDARDS.md", "LEARNINGS.md", ".claude/rules/testing.md"],
    ],
    [
      "cd /repo; sed -n 40,200p ./CODING_STANDARDS.md 2>/dev/null",
      ["./CODING_STANDARDS.md"],
    ],
    ['Get-Content "C:\\repo\\LEARNINGS.md"', ["C:\\repo\\LEARNINGS.md"]],
  ])("names the files of %s", (command, files) => {
    expect(shellReadRules(command)).toEqual(files);
  });

  it.each([
    "grep -n Motion .claude/rules/design.md",
    "ls .claude/rules",
    "wc -c .claude/rules/*.md",
    "sed -i 's/a/b/' .claude/rules/copy.md",
    "git diff origin/main -- .claude/rules/copy.md | cat",
    "cat README.md",
    "cat > note.md <<'E'\ncat .claude/rules/design.md\nE",
    "grep -n Active LEARNINGS.md",
    "git show origin/main:CODING_STANDARDS.md",
    "cat OLD_LEARNINGS.md LEARNINGS.md.bak",
    "cat >> LEARNINGS.md <<'E'\n- a new entry\nE",
    "cat entry.md >> LEARNINGS.md",
  ])("lets %s through", (command) => {
    expect(shellReadRules(command)).toEqual([]);
  });
});

describe("the hook", () => {
  it("blocks the call and names the Read tool", () => {
    const blocked = run(call("cat .claude/rules/design.md"));

    expect(blocked.status).toBe(2);
    expect(blocked.stderr).toContain("Read tool");
    expect(blocked.stderr).toContain(".claude/rules/design.md");
  });

  it.each([call("ls"), "{}", "not json"])("lets %s through", (input) => {
    expect(run(input).status).toBe(0);
  });

  it("runs before each shell call in this repo", () => {
    const { hooks } = JSON.parse(readFileSync(".claude/settings.json", "utf8"));

    expect(hooks.PreToolUse).toContainEqual(
      expect.objectContaining({
        matcher: "Bash|PowerShell",
        hooks: [
          expect.objectContaining({
            command: expect.stringContaining("scripts/rule-read-guard.mjs"),
          }),
        ],
      }),
    );
  });
});
