import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { otherWorktreeStacks, PID_FILE } from "../../scripts/dev-stacks.mjs";
import {
  noteWindowsRun,
  stopNotedWindowsRun,
  windowsPortHolders,
} from "../../scripts/lib/windows-dev-run.mjs";
import { processStartOf } from "../../scripts/seed-sandbox.mjs";
import { needs } from "../helpers/system-lacks";

const LISTENER =
  'require("node:net").createServer().listen(0, "::1", function () { console.log(this.address().port + " " + process.pid) })';

const LAUNCHER = `
const { spawn } = require("node:child_process");
spawn(process.execPath, ["-e", process.argv[1]], { stdio: "inherit" });
setInterval(() => {}, 1000);
`;

function noteFile() {
  const folder = mkdtempSync(join(tmpdir(), "windows-dev-run-"));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return join(folder, "note.pid");
}

async function listenerOf(child: ChildProcess) {
  onTestFinished(() => void child.kill());
  const [line] = await once(child.stdout as NodeJS.ReadableStream, "data");
  const [port, pid] = String(line).trim().split(" ").map(Number);
  return { port: port as number, pid: pid as number };
}

const startRun = () =>
  spawn(process.execPath, ["-e", LAUNCHER, LISTENER], {
    stdio: ["ignore", "pipe", "ignore"],
  });

const startStranger = () =>
  spawn(process.execPath, ["-e", LISTENER], {
    stdio: ["ignore", "pipe", "ignore"],
  });

describe("a dev or smoke run on Windows", { timeout: 60_000 }, () => {
  it("is stopped whole, while another node process keeps running", async (context) => {
    needs(context, "the Windows process list");
    const run = startRun();
    const stranger = startStranger();
    const ours = await listenerOf(run);
    const theirs = await listenerOf(stranger);
    const note = noteFile();
    noteWindowsRun(note, {
      pid: run.pid as number,
      startedAt: processStartOf(run.pid as number),
      launcherPid: run.pid as number,
    });
    expect(windowsPortHolders([ours.port, theirs.port])).toEqual([
      { port: ours.port, pid: ours.pid, command: "node.exe", cwd: null },
      { port: theirs.port, pid: theirs.pid, command: "node.exe", cwd: null },
    ]);

    expect(stopNotedWindowsRun(note)).toBe("stopped");

    expect(windowsPortHolders([ours.port, theirs.port])).toEqual([
      expect.objectContaining({ port: theirs.port, pid: theirs.pid }),
    ]);
    expect(stranger.exitCode).toBeNull();
    expect(existsSync(note)).toBe(false);
  });

  it("is named to a test run in another worktree, while it still runs", async (context) => {
    needs(context, "the Windows process list");
    const worktree = dirname(noteFile());
    const note = join(worktree, PID_FILE);
    const run = startRun();
    await listenerOf(run);
    const pid = run.pid as number;
    noteWindowsRun(note, {
      pid,
      startedAt: processStartOf(pid),
      launcherPid: pid,
    });
    const stacks = () =>
      otherWorktreeStacks({
        self: "C:\\elsewhere",
        worktrees: ["C:\\elsewhere", worktree],
      });
    expect(stacks()).toEqual([{ worktree, pid }]);

    stopNotedWindowsRun(note);
    noteWindowsRun(note, {
      pid: process.pid,
      startedAt: "2026-01-01T00:00:00.000000Z",
      launcherPid: pid,
    });
    expect(stacks()).toEqual([]);
  });

  it("is left alone when the note names a process that started at another time", async (context) => {
    needs(context, "the Windows process list");
    const stranger = startStranger();
    const { port, pid } = await listenerOf(stranger);
    const note = noteFile();
    noteWindowsRun(note, {
      pid,
      startedAt: "2026-01-01T00:00:00.000000Z",
      launcherPid: pid,
    });

    expect(stopNotedWindowsRun(note)).toBe("not-running");
    expect(windowsPortHolders([port])).toHaveLength(1);
  });

  it.each(["", "4821", "{}", '{"pid":4821,"startedAt":null}'])(
    "is not looked for from the note %j",
    (text) => {
      const note = noteFile();
      writeFileSync(note, text);
      expect(stopNotedWindowsRun(note)).toBe("not-running");
    },
  );

  it("is not looked for without a note", () => {
    expect(stopNotedWindowsRun(noteFile())).toBe("not-running");
  });
});
