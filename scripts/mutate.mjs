import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

export function firstFailure(output) {
  const plain = output.replace(COLOUR, "");
  const line = plain.split("\n").find((each) => /\bFAIL\b.*>/.test(each));
  return line === undefined ? "" : line.replace(/^.*?\bFAIL\b\s*/, "").trim();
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

export async function runMutations({ root, plan, clones = 4 }) {
  const command = plan.command ?? DEFAULT_COMMAND;
  const mutations = plan.mutations.map((mutation) => {
    const source = readFileSync(join(root, mutation.file), "utf8");
    return {
      ...mutation,
      source,
      mutated: applyMutation(source, mutation.find, mutation.replace),
    };
  });
  const scratch = mkdtempSync(join(tmpdir(), "maestro-mutate-"));
  try {
    const dirs = Array.from(
      { length: Math.max(1, Math.min(clones, mutations.length)) },
      (_, index) => join(scratch, `c${index}`),
    );
    await Promise.all(dirs.map((dir) => cloneRoot(root, dir)));
    const queue = [...mutations];
    const results = new Map();
    await Promise.all(
      dirs.map(async (dir) => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const target = join(dir, next.file);
          writeFileSync(target, next.mutated);
          const started = Date.now();
          const outcome = await exitOf([...command, ...next.tests], dir);
          writeFileSync(target, next.source);
          results.set(next.id, {
            id: next.id,
            red: outcome.failed,
            ms: Date.now() - started,
            test: outcome.failed ? firstFailure(outcome.output) : "",
          });
        }
      }),
    );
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
      "usage: node scripts/mutate.mjs <plan.json> [--clones=N] [--root=DIR]",
    );
    process.exit(2);
  }
  const root = resolve(
    flag(args, "root") ?? resolve(fileURLToPath(import.meta.url), "../.."),
  );
  const clones = Number(flag(args, "clones") ?? 4);
  const plan = JSON.parse(readFileSync(planPath, "utf8"));
  try {
    const results = await runMutations({ root, plan, clones });
    for (const result of results) {
      console.log(
        `${result.red ? "RED  " : "green"} ${result.id} ${result.ms}ms ${result.test}`.trimEnd(),
      );
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
