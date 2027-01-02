import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { refusedApmCommands } from "../../scripts/apm-command-guard.mjs";

const run = (input: string) =>
  spawnSync(process.execPath, ["scripts/apm-command-guard.mjs"], {
    encoding: "utf8",
    input,
  });

const call = (command: string) => JSON.stringify({ tool_input: { command } });

describe("an apm command that reaches past what it names", () => {
  it.each([
    "apm uninstall -g",
    "apm uninstall --global --verbose",
    "cd /tmp/x && HOME=/tmp/h apm uninstall -g 2>&1 | tail -3",
    "apm uninstall -g; ls",
    "apm.exe uninstall -g",
  ])("refuses a global uninstall without a package: %s", (command) => {
    expect(refusedApmCommands(command)).toEqual([
      expect.stringContaining("Name the package"),
    ]);
  });

  it.each([
    "apm compile",
    "apm compile --user-scope",
    "cd repo && apm compile -t claude",
  ])("refuses a compile that writes: %s", (command) => {
    expect(refusedApmCommands(command)).toEqual([
      expect.stringContaining("--validate or --dry-run"),
    ]);
  });

  it.each([
    "apm uninstall -g github.com/fimoklei/maestro-test-harness#v0.6.0",
    "apm uninstall fimoklei/maestro-test-harness -g",
    "apm compile --validate",
    "apm compile --dry-run -t claude",
    "apm install -g some/package",
    "grep -n 'apm uninstall -g' docs/apm-behavior.md",
    'git log --grep "apm compile"',
    "cat > note.md <<'E'\napm compile\nE",
    "pnpm apm:gate",
  ])("lets %s through", (command) => {
    expect(refusedApmCommands(command)).toEqual([]);
  });
});

describe("the apm hook", () => {
  it("blocks the call and says what to run instead", () => {
    const blocked = run(call("apm compile"));

    expect(blocked.status).toBe(2);
    expect(blocked.stderr).toContain("--validate or --dry-run");
  });

  it.each([call("ls"), "{}", "not json"])("lets %s through", (input) => {
    expect(run(input).status).toBe(0);
  });

  it("runs before each shell call in this repo", () => {
    const { hooks } = JSON.parse(readFileSync(".claude/settings.json", "utf8"));
    const commands = hooks.PreToolUse.filter(
      ({ matcher }: { matcher: string }) => matcher === "Bash|PowerShell",
    ).flatMap(({ hooks }: { hooks: { command: string }[] }) =>
      hooks.map(({ command }) => command),
    );

    expect(commands).toContainEqual(
      expect.stringContaining("scripts/apm-command-guard.mjs"),
    );
  });
});
