import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LINT_STEPS, runSteps } from "../../scripts/lint.mjs";

const repo = resolve(import.meta.dirname, "../..");

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-lint-steps-"));
  mkdirSync(join(root, "scripts"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const step = (name: string, source: string) => {
  const script = `scripts/${name}.mjs`;
  writeFileSync(join(root, script), source);
  return { name, args: [script] };
};

describe("the lint run", () => {
  it("passes when every step passes", async () => {
    const steps = [step("one", ""), step("two", "")];

    expect(await runSteps({ root, steps, limit: 2 })).toEqual([
      { name: "one", exitCode: 0, output: "" },
      { name: "two", exitCode: 0, output: "" },
    ]);
  });

  it("reports every failing step with its own output, in the order of the list", async () => {
    const steps = [
      step(
        "slow",
        'setTimeout(() => { console.log("slow says no"); process.exit(1); }, 300);',
      ),
      step("fine", ""),
      step("quick", 'console.error("quick says no"); process.exitCode = 2;'),
    ];

    expect(await runSteps({ root, steps, limit: 3 })).toEqual([
      { name: "slow", exitCode: 1, output: "slow says no\n" },
      { name: "fine", exitCode: 0, output: "" },
      { name: "quick", exitCode: 2, output: "quick says no\n" },
    ]);
  });

  it("fails a step that a signal or a missing script stops", async () => {
    const steps = [
      step("killed", 'process.kill(process.pid, "SIGKILL");'),
      { name: "missing", args: ["scripts/missing.mjs"] },
    ];

    const results = await runSteps({ root, steps, limit: 2 });

    expect(results.map(({ exitCode }) => exitCode === 0)).toEqual([
      false,
      false,
    ]);
  });

  it("runs no more steps at once than the limit", async () => {
    const log = JSON.stringify(join(root, "log.txt"));
    const source = `import { appendFileSync } from "node:fs";
appendFileSync(${log}, "+");
setTimeout(() => appendFileSync(${log}, "-"), 100);`;
    const steps = ["a", "b", "c", "d", "e"].map((name) => step(name, source));

    await runSteps({ root, steps, limit: 2 });

    let running = 0;
    const counts = [...readFileSync(join(root, "log.txt"), "utf8")].map(
      (mark) => {
        running += mark === "+" ? 1 : -1;
        return running;
      },
    );
    expect(counts).toHaveLength(10);
    expect(Math.max(...counts)).toBeLessThanOrEqual(2);
  });

  describe("started as a command", () => {
    beforeEach(() => {
      const guard = "scripts/rules-guard.mjs";
      expect(LINT_STEPS.map(({ args }) => args[0])).toContain(guard);
      writeFileSync(
        join(root, "scripts/lint.mjs"),
        readFileSync(join(repo, "scripts/lint.mjs"), "utf8"),
      );
      step(
        "rules-guard",
        'console.log("a broken rule"); process.exitCode = 1;',
      );
    });

    const lintFrom = (folder: string) =>
      spawnSync(process.execPath, [join(folder, "scripts/lint.mjs")], {
        cwd: folder,
        encoding: "utf8",
      });

    it("ends with exit code 1 and names the failing step", () => {
      const { status, stdout } = lintFrom(root);

      expect(status).toBe(1);
      expect(stdout).toContain("--- rules-guard failed (exit 1) ---");
      expect(stdout).toContain("a broken rule");
    });

    it("runs the steps when its folder is reached through a link", () => {
      const link = join(root, "link");
      symlinkSync(root, link, "junction");

      const { status, stdout } = lintFrom(link);

      expect(status).toBe(1);
      expect(stdout).toContain("--- rules-guard failed (exit 1) ---");
    });
  });
});
