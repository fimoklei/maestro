import { readFileSync, rmSync, writeFileSync } from "node:fs";
import {
  processTable,
  readWindowsListeners,
  readWindowsProcesses,
  stopWindowsRun,
} from "./windows-processes.mjs";

const LAUNCHER_CLEANUP_MS = 15_000;

export function noteWindowsRun(noteFile, { pid, startedAt, launcherPid }) {
  writeFileSync(noteFile, JSON.stringify({ pid, startedAt, launcherPid }));
}

function readNote(noteFile) {
  try {
    const note = JSON.parse(readFileSync(noteFile, "utf8"));
    return Number.isInteger(note?.pid) &&
      note.pid > 4 &&
      typeof note.startedAt === "string"
      ? note
      : null;
  } catch {
    return null;
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function waitForLauncherCleanup(launcherPid) {
  if (!Number.isInteger(launcherPid) || launcherPid === process.pid) return;
  const pause = new Int32Array(new SharedArrayBuffer(4));
  const deadline = Date.now() + LAUNCHER_CLEANUP_MS;
  while (isAlive(launcherPid) && Date.now() < deadline)
    Atomics.wait(pause, 0, 0, 100);
}

export function stopNotedWindowsRun(noteFile) {
  const note = readNote(noteFile);
  const outcome = note === null ? "not-running" : stopWindowsRun(note);
  if (outcome === "stopped") waitForLauncherCleanup(note.launcherPid);
  if (outcome === "stopped" || outcome === "not-running")
    rmSync(noteFile, { force: true });
  return outcome;
}

export function runningWindowsStack(noteFile) {
  const note = readNote(noteFile);
  if (note === null) return null;
  const table = processTable(readWindowsProcesses() ?? []);
  return table.startOf(note.pid) === note.startedAt ? note.pid : null;
}

export function windowsPortHolders(ports) {
  const listeners = ports.map((port) => ({
    port,
    pids: readWindowsListeners(port),
  }));
  if (listeners.every(({ pids }) => pids?.length === 0)) return [];
  const table = processTable(readWindowsProcesses() ?? []);
  return listeners.flatMap(({ port, pids }) =>
    (pids ?? [null]).map((pid) => ({
      port,
      pid,
      command: pid === null ? null : table.nameOf(pid),
      cwd: null,
    })),
  );
}
