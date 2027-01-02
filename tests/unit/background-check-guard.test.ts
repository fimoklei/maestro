import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hidesCheckResult } from "../../scripts/background-check-guard.mjs";

const run = (input: string) =>
  spawnSync(process.execPath, ["scripts/background-check-guard.mjs"], {
    encoding: "utf8",
    input,
  });

const call = (command: string, background = true) =>
  JSON.stringify({ tool_input: { command, run_in_background: background } });

describe("a background check whose exit code is lost", () => {
  it.each([
    'pnpm test:affected > a.log 2>&1; echo "exit $?"; grep FAIL a.log | head',
    "cd /repo && pnpm lint; tail -5 lint.log",
    "pnpm typecheck\necho done",
    "./node_modules/.bin/vitest run a.test.ts; exit 0",
    "pnpm lint || true",
    "pnpm lint & pnpm typecheck & wait",
    "(pnpm test:web; echo done)",
    "CI=1 node scripts/run-tests.mjs --project web; date",
    "pnpm --filter web test; date",
  ])("is found in %s", (command) => {
    expect(hidesCheckResult(command)).toBe(true);
  });

  it.each([
    "pnpm test:affected",
    "cd /repo; pnpm test:affected > a.log 2>&1",
    "pnpm lint && pnpm typecheck",
    "{ pnpm lint; }",
    "pnpm lint 2>&1 | tail -5",
    "pnpm lint > a.log; code=$?; tail a.log; exit $code",
    "pnpm lint; exit $LASTEXITCODE",
    "pnpm lint || exit 1; pnpm typecheck",
    "set -e; pnpm lint; pnpm typecheck",
    'vitest run -t "first; second"',
    "cat > note.md <<'E'\npnpm lint\nE\ndate",
    "grep -n lint package.json; date",
    "pnpm main:state; date",
    "pnpm test:affected \\\n  --since origin/main",
  ])("is not found in %s", (command) => {
    expect(hidesCheckResult(command)).toBe(false);
  });
});

describe("the hook", () => {
  it("blocks the call and says how to keep the result", () => {
    const blocked = run(call("pnpm lint; date"));

    expect(blocked.status).toBe(2);
    expect(blocked.stderr).toContain("last command");
  });

  it.each([
    call("pnpm lint"),
    call("pnpm lint; date", false),
    "{}",
    "not json",
  ])("lets %s through", (input) => {
    expect(run(input).status).toBe(0);
  });

  it("runs before each shell call in this repo", () => {
    const { hooks } = JSON.parse(readFileSync(".claude/settings.json", "utf8"));

    expect(hooks.PreToolUse).toContainEqual(
      expect.objectContaining({
        matcher: "Bash|PowerShell",
        hooks: [
          expect.objectContaining({
            command: expect.stringContaining(
              "scripts/background-check-guard.mjs",
            ),
          }),
        ],
      }),
    );
  });
});
