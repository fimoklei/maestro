import type { PortHolder } from "../port-holders.mjs";

export function noteWindowsRun(
  noteFile: string,
  run: { pid: number; startedAt: string | null; launcherPid: number },
): void;

export function stopNotedWindowsRun(
  noteFile: string,
): "stopped" | "not-running" | "still-running" | "unknown";

export function runningWindowsStack(noteFile: string): number | null;

export function windowsPortHolders(ports: number[]): PortHolder[];
