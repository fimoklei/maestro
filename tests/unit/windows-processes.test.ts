import { describe, expect, it } from "vitest";
import {
  listenersInNetstat,
  processTable,
  stopWindowsRun,
  type WindowsProcess,
} from "../../scripts/lib/windows-processes.mjs";

const at = (second: number) =>
  `2026-12-27T10:00:${String(second).padStart(2, "0")}.000000Z`;

const process = (
  pid: number,
  parentPid: number,
  second: number,
): WindowsProcess => ({
  pid,
  parentPid,
  name: "node.exe",
  startedAt: at(second),
});

const shell = process(100, 90, 10);
const pnpm = process(110, 100, 11);
const server = process(120, 110, 12);
const vite = process(130, 110, 13);
const launcher = process(90, 80, 9);
const stranger = process(500, 80, 5);
const run = [launcher, shell, pnpm, server, vite, stranger];
const root = { pid: 100, startedAt: at(10) };

describe("listenersInNetstat", () => {
  const output = [
    "",
    "Actieve verbindingen",
    "",
    "  Proto  Lokaal adres           Extern adres           Status          PID",
    "  TCP    127.0.0.1:21500        0.0.0.0:0              LISTENING       120",
    "  TCP    [::1]:21501            [::]:0                 ABHÖREN         130",
    "  TCP    127.0.0.1:21500        127.0.0.1:50111        ESTABLISHED     120",
    "  TCP    127.0.0.1:50111        127.0.0.1:21500        ESTABLISHED     999",
    "  TCP    127.0.0.1:215          0.0.0.0:0              LISTENING       777",
    "  UDP    0.0.0.0:21500          *:*                                    888",
  ].join("\r\n");

  it.each([
    [21500, [120]],
    [21501, [130]],
    [21502, []],
  ])(
    "names who listens on port %i, whatever Windows' language",
    (port, pids) => {
      expect(listenersInNetstat(output, port)).toEqual(pids);
    },
  );

  it("names a program that listens on both address families once", () => {
    const both =
      "  TCP    0.0.0.0:80   0.0.0.0:0   LISTENING   4\n  TCP    [::]:80   [::]:0   LISTENING   4\n";
    expect(listenersInNetstat(both, 80)).toEqual([4]);
  });

  it("answers null, never a free port, when it shows no connection at all", () => {
    expect(listenersInNetstat("", 21500)).toBeNull();
  });
});

describe("processTable", () => {
  it("walks from a listener up to the launcher", () => {
    const table = processTable(run);
    expect(table.parentOf(120)).toBe(110);
    expect(table.parentOf(110)).toBe(100);
    expect(table.startOf(100)).toBe(at(10));
  });

  it("gives no parent when the parent's id went to a younger process", () => {
    const table = processTable([process(110, 100, 11), process(100, 1, 40)]);
    expect(table.parentOf(110)).toBe(0);
  });

  it("cannot place a process that is gone", () => {
    const table = processTable(run);
    expect(table.parentOf(777)).toBeNull();
    expect(table.startOf(777)).toBeNull();
  });
});

function computer(initial: WindowsProcess[]) {
  let alive = initial;
  const stopped: number[] = [];
  let second = 30;
  return {
    stopped,
    alive: () => alive.map(({ pid }) => pid),
    add: (...more: WindowsProcess[]) => {
      alive = [...alive, ...more];
    },
    read: () => alive,
    stop: (targets: { pid: number; startedAt: string }[]) => {
      second += 1;
      const ids = targets
        .filter((target) =>
          alive.some(
            (each) =>
              each.pid === target.pid && each.startedAt === target.startedAt,
          ),
        )
        .map(({ pid }) => pid);
      stopped.push(...ids);
      alive = alive.filter(({ pid }) => !ids.includes(pid));
      return { gone: ids.map((pid) => ({ pid, goneBy: at(second) })), alive };
    },
  };
}

describe("stopWindowsRun", () => {
  it("stops the run's own processes and no other", () => {
    const pc = computer(run);
    expect(stopWindowsRun(root, pc)).toBe("stopped");
    expect(pc.stopped.sort()).toEqual([100, 110, 120, 130]);
    expect(pc.alive()).toEqual([90, 500]);
  });

  it("leaves everything alone when the id now belongs to another process", () => {
    const pc = computer([process(100, 1, 25), process(110, 100, 26)]);
    expect(stopWindowsRun(root, pc)).toBe("not-running");
    expect(pc.stopped).toEqual([]);
  });

  it("leaves an older process alone whose dead parent's id the run reuses", () => {
    const pc = computer([...run, process(600, 120, 3)]);
    stopWindowsRun(root, pc);
    expect(pc.alive()).toContain(600);
  });

  it("also stops a process the run started while it was being stopped", () => {
    const pc = computer(run);
    let late = true;
    const stop: typeof pc.stop = (targets) => {
      if (late) pc.add(process(140, 110, 30));
      late = false;
      return pc.stop(targets);
    };
    expect(stopWindowsRun(root, { ...pc, stop })).toBe("stopped");
    expect(pc.alive()).toEqual([90, 500]);
  });

  it("leaves a child alone of a process that took a stopped id", () => {
    const pc = computer(run);
    let first = true;
    const stop: typeof pc.stop = (targets) => {
      const { gone } = pc.stop(targets);
      if (first) pc.add(process(700, 110, 50));
      first = false;
      return { gone, alive: pc.read() };
    };
    expect(stopWindowsRun(root, { ...pc, stop })).toBe("stopped");
    expect(pc.alive()).toContain(700);
  });

  it("says so when a process of the run survives", () => {
    const stop = () => ({ gone: [], alive: run });
    expect(stopWindowsRun(root, { read: () => run, stop })).toBe(
      "still-running",
    );
  });

  it("claims nothing when Windows cannot list its processes", () => {
    const stop = () => ({ gone: [], alive: null });
    expect(stopWindowsRun(root, { read: () => null, stop })).toBe("unknown");
  });

  it("knows the run is gone from the list the stop itself returns", () => {
    const pc = computer(run);
    let listed = false;
    const read = () => {
      if (listed) return null;
      listed = true;
      return pc.read();
    };
    expect(stopWindowsRun(root, { ...pc, read })).toBe("stopped");
    expect(pc.alive()).toEqual([90, 500]);
  });

  it("claims nothing when the stop fails halfway, with a child of a killed process still alive", () => {
    const pc = computer(run);
    const stop: typeof pc.stop = (targets) => {
      pc.add(process(140, 110, 30));
      pc.stop(targets);
      throw new Error("PowerShell stopped with code 1");
    };
    expect(stopWindowsRun(root, { ...pc, stop })).toBe("unknown");
    expect(pc.alive()).toContain(140);
  });

  it("claims nothing when Windows cannot list its processes after the stop", () => {
    const pc = computer(run);
    const stop = (targets: Parameters<typeof pc.stop>[0]) => ({
      gone: pc.stop(targets).gone,
      alive: null,
    });
    expect(stopWindowsRun(root, { ...pc, stop })).toBe("unknown");
  });
});
