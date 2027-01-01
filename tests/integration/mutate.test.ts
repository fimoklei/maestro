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
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyMutation,
  failedTests,
  runMutations,
} from "../../scripts/mutate.mjs";

const mutate = resolve(import.meta.dirname, "../../scripts/mutate.mjs");
const GUARDED = "export const limit = 3;\nexport const label = 'kept';\n";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-mutate-test-"));
  plant("src/guarded.js", GUARDED);
  plant(
    "check.mjs",
    "import { readFileSync } from 'node:fs';\nif (!readFileSync('src/guarded.js', 'utf8').includes('limit = 3')) { console.log(' FAIL  check.mjs > keeps the limit'); process.exit(1); }\n",
  );
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function plant(path: string, content: string): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

const limit = {
  id: "limit",
  file: "src/guarded.js",
  find: "limit = 3",
  replace: "limit = 4",
  tests: [],
};
const label = {
  id: "label",
  file: "src/guarded.js",
  find: "'kept'",
  replace: "'gone'",
  tests: [],
};
const plan = {
  command: [process.execPath, "check.mjs"],
  mutations: [limit, label],
};

describe("mutate", () => {
  it("replaces the one match of an anchor", () => {
    expect(applyMutation("a b c", "b", "x")).toBe("a x c");
  });

  it("refuses an anchor that matches nothing or more than once", () => {
    expect(() => applyMutation("a b c", "z", "x")).toThrow("found 0");
    expect(() => applyMutation("b b", "b", "x")).toThrow("found 2");
  });

  it("names each failing test once, without colour codes", () => {
    const first = "\x1b[41m FAIL \x1b[49m src/a.test.ts > A > breaks\n";

    expect(
      failedTests(`ok\n${first}${first} FAIL  src/b.test.ts > B > breaks\n`),
    ).toEqual(["src/a.test.ts > A > breaks", "src/b.test.ts > B > breaks"]);
  });

  it("reports a mutation red when a test catches it, green when none does", async () => {
    const results = await runMutations({ root, plan, clones: 2 });

    expect(
      results.map(({ id, red, caughtBy }) => ({ id, red, caughtBy })),
    ).toEqual([
      { id: "limit", red: true, caughtBy: ["check.mjs > keeps the limit"] },
      { id: "label", red: false, caughtBy: [] },
    ]);
  });

  it("names every test that catches a mutation when asked for all", () => {
    plant(
      "check.mjs",
      "import { readFileSync } from 'node:fs';\nif (!readFileSync('src/guarded.js', 'utf8').includes('limit = 3')) { console.log(' FAIL  a > one'); if (!process.argv.includes('--bail=1')) console.log(' FAIL  b > two'); process.exit(1); }\n",
    );
    const planPath = join(root, "plan.json");
    writeFileSync(
      planPath,
      JSON.stringify({
        command: [...plan.command, "--bail=1"],
        mutations: [limit],
      }),
    );
    const lines = (...flags: string[]) =>
      spawnSync(
        process.execPath,
        [mutate, planPath, `--root=${root}`, ...flags],
        { encoding: "utf8" },
      ).stdout.split("\n");

    expect(lines()).toEqual([
      expect.stringMatching(/^RED {3}limit \d+ms a > one$/),
      "",
    ]);
    expect(lines("--all")).toEqual([
      expect.stringMatching(/^RED {3}limit \d+ms a > one$/),
      "      b > two",
      "",
    ]);
  });

  it("starts the repository's own vitest when the plan names no command", async () => {
    plant(
      "node_modules/vitest/vitest.mjs",
      "import { readFileSync } from 'node:fs';\nif (process.argv[2] !== 'run' || !readFileSync('src/guarded.js', 'utf8').includes('limit = 3')) process.exit(1);\n",
    );

    const results = await runMutations({
      root,
      plan: { mutations: [limit, label] },
      clones: 1,
    });

    expect(results.map(({ id, red }) => ({ id, red }))).toEqual([
      { id: "limit", red: true },
      { id: "label", red: false },
    ]);
  });

  it("refuses the whole plan when the command cannot start", async () => {
    await expect(
      runMutations({
        root,
        plan: { ...plan, command: ["no-such-program"] },
      }),
    ).rejects.toThrow("ENOENT");
  });

  it("shows a mutation to a test that reaches the file through a link", async () => {
    plant(
      "app/check.mjs",
      "import { readFileSync } from 'node:fs';\nprocess.exit(readFileSync('app/linked/guarded.js', 'utf8').includes('limit = 3') ? 0 : 1);\n",
    );
    symlinkSync(join("..", "src"), join(root, "app", "linked"), "dir");

    const [result] = await runMutations({
      root,
      plan: {
        command: [process.execPath, "app/check.mjs"],
        mutations: [limit],
      },
    });

    expect(result?.red).toBe(true);
  });

  it("leaves the source tree untouched", async () => {
    await runMutations({ root, plan, clones: 1 });

    expect(readFileSync(join(root, "src/guarded.js"), "utf8")).toBe(GUARDED);
  });

  it("puts each file back before the next mutation in the same clone", async () => {
    plant("src/other.js", "export const other = 1;\n");

    const results = await runMutations({
      root,
      clones: 1,
      plan: {
        ...plan,
        mutations: [
          limit,
          {
            id: "other",
            file: "src/other.js",
            find: "1",
            replace: "2",
            tests: [],
          },
        ],
      },
    });

    expect(results.map(({ id, red }) => ({ id, red }))).toEqual([
      { id: "limit", red: true },
      { id: "other", red: false },
    ]);
  });

  it("refuses the whole plan when an anchor is wrong", async () => {
    await expect(
      runMutations({
        root,
        plan: {
          ...plan,
          mutations: [{ ...limit, find: "missing" }],
        },
      }),
    ).rejects.toThrow("found 0");
  });

  it("refuses the whole plan when a test file it names does not exist", async () => {
    await expect(
      runMutations({
        root,
        plan: {
          ...plan,
          mutations: [{ ...limit, tests: ["src/typo.test.ts"] }],
        },
      }),
    ).rejects.toThrow("no such test file: src/typo.test.ts");
  });

  it("refuses the whole plan when a test fails without a mutation", async () => {
    plant(
      "check.mjs",
      "console.log(' FAIL  check.mjs > is broken already'); process.exit(1);\n",
    );

    await expect(runMutations({ root, plan })).rejects.toThrow(
      "fails without a mutation: check.mjs > is broken already",
    );
  });

  it("refuses the whole plan when its title pattern matches no test", async () => {
    plant("check.mjs", "console.log('      Tests  35 skipped (35)');\n");

    await expect(
      runMutations({
        root,
        plan: { ...plan, mutations: [{ ...limit, tests: ["-t", "typo"] }] },
      }),
    ).rejects.toThrow("no test ran: -t typo");
  });

  it("prints one line per mutation from the command line", () => {
    const planPath = join(root, "plan.json");
    writeFileSync(planPath, JSON.stringify(plan));

    const result = spawnSync(
      process.execPath,
      [mutate, planPath, `--root=${root}`, "--clones=2"],
      { encoding: "utf8" },
    );

    expect(result.status).toBe(0);
    expect(result.stdout.split("\n")).toEqual([
      expect.stringMatching(
        /^RED {3}limit \d+ms check\.mjs > keeps the limit$/,
      ),
      expect.stringMatching(/^green label \d+ms$/),
      "",
    ]);
  });
});
