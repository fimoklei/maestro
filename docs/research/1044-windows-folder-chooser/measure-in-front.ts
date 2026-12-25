import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import { runHelper } from "../../../packages/core/src/folder-chooser/run-helper";
import { WindowsFolderChooser } from "../../../packages/core/src/folder-chooser/windows-folder-chooser";

const OK = 1;
const CANCEL = 2;
const WHILE_RAISING_MS = 1_800;
const AFTER_RAISING_MS = 12_000;
const SHORT_LIMIT_MS = 3_000;
const run = promisify(execFile);

async function measureOpening(start: string, button: number, delay: number) {
  const answer = new WindowsFolderChooser().open(start);
  await wait(delay);
  const probe = await run(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      join(import.meta.dirname, "probe-in-front.ps1"),
      "-NodePid",
      String(process.pid),
      "-Button",
      String(button),
    ],
    { windowsHide: true },
  );
  const got = await answer;
  const samePath = got.kind === "picked" && got.output === start;
  console.log(delay, probe.stdout.trim(), "answer:", got.kind, samePath);
}

async function measureTimeLimit(start: string) {
  const limited = new WindowsFolderChooser({
    run: (file, args, options) =>
      runHelper(file, args, { ...options, timeout: SHORT_LIMIT_MS }),
  });
  const started = Date.now();
  const answer = await limited.open(start);
  console.log("time limit:", answer.kind, Date.now() - started, "ms");
}

async function main() {
  const start = await mkdtemp(join(tmpdir(), "maestro-ü-日本-"));
  try {
    await measureOpening(start, OK, WHILE_RAISING_MS);
    await measureOpening(start, CANCEL, WHILE_RAISING_MS);
    await measureOpening(start, OK, WHILE_RAISING_MS);
    await measureOpening(start, CANCEL, AFTER_RAISING_MS);
    await measureTimeLimit(start);
  } finally {
    await rm(start, { recursive: true });
  }
}

await main();
