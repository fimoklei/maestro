#!/usr/bin/env node
// Runs lint, typecheck and tests as separate processes, then one summary:
// chaining them with `&&` hides later results behind the first failure.

import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

import { describeOtherStacks, otherWorktreeStacks } from "./dev-stacks.mjs";
import { verifyPlan } from "./lib/verify-plan.mjs";
import { listWorktrees } from "./port-holders.mjs";
import {
  finishRun,
  forgetGreenRun,
  startRun,
  treeFingerprint,
} from "./verify-reuse.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const logDir = resolve(repoRoot, ".logs");

const readPlan = () => {
  try {
    return verifyPlan(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(2);
  }
};

const { force, reuses, steps } = readPlan();

const runStep = (step, { stdout, stderr }) =>
  new Promise((done) => {
    const logPath = resolve(logDir, step.log);
    const log = step.writesOwnLog
      ? null
      : createWriteStream(logPath, { flags: "w" });

    log?.write(`command: ${step.command} ${step.args.join(" ")}\n`);
    log?.write(`started: ${new Date().toISOString()}\n---\n`);

    // pnpm is a .cmd shim on Windows; spawn can't launch that without a shell.
    const child = spawn(step.command, step.args, {
      cwd: repoRoot,
      env: { ...process.env, FORCE_COLOR: "1" },
      stdio: ["inherit", "pipe", "pipe"],
      shell: process.platform === "win32",
    });

    const tee = (source, sink) => {
      source.on("data", (chunk) => {
        sink.write(chunk);
        log?.write(stripVTControlCharacters(chunk.toString()));
      });
    };

    tee(child.stdout, stdout);
    tee(child.stderr, stderr);

    child.on("error", (error) => {
      stderr.write(`failed to start ${step.name}: ${error.message}\n`);
      log?.end(`\n---\nfailed to start: ${error.message}\n`);
      done({ ...step, logPath, exitCode: 1 });
    });

    child.on("close", (code) => {
      const exitCode = code ?? 1;
      const tail = `---\nfinished: ${new Date().toISOString()}\nexit code: ${exitCode}\n`;
      if (log) log.end(tail, () => done({ ...step, logPath, exitCode }));
      else done({ ...step, logPath, exitCode });
    });
  });

const fingerprint = () => {
  try {
    return treeFingerprint(repoRoot);
  } catch {
    return null;
  }
};

mkdirSync(logDir, { recursive: true });

const before = reuses ? fingerprint() : null;
const reusable = reuses ? startRun(logDir, before, { force }) : null;
if (!reuses) forgetGreenRun(logDir);

if (reusable) {
  process.stdout.write(
    `\n=== verify ===\n  Reusing the green run that finished ${reusable.finishedAt}.\n` +
      "  Nothing changed since. Its logs are in .logs/.\n" +
      "  Run `pnpm verify --force` to check everything again.\n",
  );
  process.exit(0);
}

const busyWarning = describeOtherStacks(
  otherWorktreeStacks({
    self: realpathSync(repoRoot),
    worktrees: listWorktrees(repoRoot),
  }),
);
if (busyWarning) process.stdout.write(`\n${busyWarning}\n`);

const heading = (step) => `\n=== ${step.name} ===\n`;

const runHeld = async (step) => {
  const held = [];
  const sink = { write: (chunk) => held.push(chunk) };
  const result = await runStep(step, { stdout: sink, stderr: sink });
  process.stdout.write(heading(step));
  for (const chunk of held) process.stdout.write(chunk);
  return result;
};

const quick = steps.filter((step) => !step.writesOwnLog);
const slow = steps.filter((step) => step.writesOwnLog);
const results = await Promise.all(quick.map(runHeld));
for (const step of slow) {
  process.stdout.write(heading(step));
  results.push(await runStep(step, process));
}

process.stdout.write("\n=== verify ===\n");
for (const result of results) {
  const passed = result.exitCode === 0;
  const mark = passed ? "PASS" : "FAIL";
  const where = passed ? "" : `  → .logs/${result.log}`;
  process.stdout.write(`  ${mark}  ${result.name}${where}\n`);
}
if (busyWarning) process.stdout.write(`${busyWarning}\n`);

const failed = results.filter((result) => result.exitCode !== 0);
const outcome = reuses
  ? finishRun(logDir, {
      passed: failed.length === 0,
      before,
      after: fingerprint(),
      finishedAt: new Date().toISOString(),
      logs: steps.map((step) => step.log),
    })
  : "affected-only";
const notRecorded = {
  "tree-changed": "The tree changed during this run",
  "no-fingerprint": "git could not fingerprint the tree",
};
if (notRecorded[outcome]) {
  process.stdout.write(
    `  ${notRecorded[outcome]}, so the next verify runs in full.\n`,
  );
}
process.exit(failed.length === 0 ? 0 : 1);
