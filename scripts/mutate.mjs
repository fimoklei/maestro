import { execFile } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

const DEFAULT_COMMAND = [
  process.execPath,
  "node_modules/vitest/vitest.mjs",
  "run",
  "--bail=1",
];

export function applyMutation(source, find, replace) {
  const parts = source.split(find);
  if (parts.length !== 2) {
    throw new Error(
      `expected one match, found ${parts.length - 1}: ${JSON.stringify(find)}`,
    );
  }
  return parts.join(replace);
}

export function failedTests(output) {
  const named = output
    .replace(COLOUR, "")
    .split("\n")
    .filter((line) => /\bFAIL\b.*>/.test(line))
    .map((line) => line.replace(/^.*?\bFAIL\b\s*/, "").trim());
  return [...new Set(named)];
}

function ranNoTest(output) {
  const plain = output.replace(COLOUR, "");
  const summary = plain.split("\n").find((line) => /^\s*Tests\s/.test(line));
  return summary !== undefined && !summary.includes("passed");
}

function refuseMissingTestFiles(root, selections) {
  const missing = selections
    .flat()
    .filter(
      (arg) => /\.test\.tsx?$/.test(arg) && !existsSync(resolve(root, arg)),
    );
  if (missing.length > 0) {
    throw new Error(`no such test file: ${missing.join(", ")}`);
  }
}

function distinctSelections(mutations) {
  return [
    ...new Map(
      mutations.map(({ tests }) => [JSON.stringify(tests), tests]),
    ).values(),
  ];
}

async function refuseUnusableSelection(command, tests, dir) {
  const clean = await exitOf([...command, ...tests], dir);
  const named = tests.join(" ") || "the whole command";
  if (clean.failed) {
    throw new Error(
      `fails without a mutation: ${failedTests(clean.output)[0] ?? named}`,
    );
  }
  if (ranNoTest(clean.output)) {
    throw new Error(`no test ran: ${named}`);
  }
}

async function drain(queue, dirs, work) {
  const workers = await Promise.allSettled(
    dirs.map(async (dir) => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          await work(next, dir);
        } catch (error) {
          queue.length = 0;
          throw error;
        }
      }
    }),
  );
  const stopped = workers.find(({ status }) => status === "rejected");
  if (stopped !== undefined) throw stopped.reason;
}

async function cloneRoot(root, into) {
  if (process.platform === "win32") {
    await cp(root, into, { recursive: true, verbatimSymlinks: true });
    return;
  }
  const flags = process.platform === "darwin" ? ["-cR"] : ["-R"];
  await run("cp", [...flags, root, into]);
}

async function exitOf(command, cwd) {
  const [bin, ...args] = command;
  try {
    const { stdout, stderr } = await run(bin, args, {
      cwd,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { failed: false, output: stdout + stderr };
  } catch (error) {
    if (error.syscall?.startsWith("spawn")) throw error;
    return {
      failed: true,
      output: `${error.stdout ?? ""}${error.stderr ?? ""}`,
    };
  }
}

export async function runMutations({ root, plan, clones = 4, all = false }) {
  const command = (plan.command ?? DEFAULT_COMMAND).filter(
    (arg) => !(all && arg.startsWith("--bail")),
  );
  const mutations = plan.mutations.map((mutation) => {
    const source = readFileSync(join(root, mutation.file), "utf8");
    return {
      ...mutation,
      source,
      mutated: applyMutation(source, mutation.find, mutation.replace),
    };
  });
  const selections = distinctSelections(mutations);
  refuseMissingTestFiles(root, selections);
  const scratch = mkdtempSync(join(tmpdir(), "maestro-mutate-"));
  try {
    const dirs = Array.from(
      { length: Math.max(1, Math.min(clones, mutations.length)) },
      (_, index) => join(scratch, `c${index}`),
    );
    await Promise.all(dirs.map((dir) => cloneRoot(root, dir)));
    await drain([...selections], dirs, (tests, dir) =>
      refuseUnusableSelection(command, tests, dir),
    );
    const results = new Map();
    await drain([...mutations], dirs, async (next, dir) => {
      const target = join(dir, next.file);
      writeFileSync(target, next.mutated);
      const started = Date.now();
      const outcome = await exitOf([...command, ...next.tests], dir);
      writeFileSync(target, next.source);
      results.set(next.id, {
        id: next.id,
        red: outcome.failed,
        ms: Date.now() - started,
        caughtBy: outcome.failed ? failedTests(outcome.output) : [],
      });
    });
    return mutations.map((mutation) => results.get(mutation.id));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function flag(args, name) {
  const found = args.find((arg) => arg.startsWith(`--${name}=`));
  return found === undefined ? undefined : found.slice(name.length + 3);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const planPath = args.find((arg) => !arg.startsWith("--"));
  if (planPath === undefined) {
    console.error(
      "usage: node scripts/mutate.mjs <plan.json> [--all] [--clones=N] [--root=DIR]",
    );
    process.exit(2);
  }
  const root = resolve(
    flag(args, "root") ?? resolve(fileURLToPath(import.meta.url), "../.."),
  );
  const clones = Number(flag(args, "clones") ?? 4);
  const plan = JSON.parse(readFileSync(planPath, "utf8"));
  try {
    const results = await runMutations({
      root,
      plan,
      clones,
      all: args.includes("--all"),
    });
    for (const result of results) {
      const [first = "", ...others] = result.caughtBy;
      console.log(
        `${result.red ? "RED  " : "green"} ${result.id} ${result.ms}ms ${first}`.trimEnd(),
      );
      for (const other of others) console.log(`      ${other}`);
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
