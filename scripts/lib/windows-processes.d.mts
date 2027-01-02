export interface WindowsProcess {
  pid: number;
  parentPid: number;
  name: string;
  startedAt: string | null;
}

export interface WindowsRun {
  pid: number;
  startedAt: string;
}

export interface ProcessTable {
  startOf(pid: number): string | null;
  parentOf(pid: number): number | null;
  nameOf(pid: number): string | null;
}

export function powershellCommand(script: string): {
  file: string;
  args: string[];
};

export function listenersInNetstat(
  output: string,
  port: number,
): number[] | null;

export function readWindowsListeners(port: number): number[] | null;

export function readWindowsProcesses(): WindowsProcess[] | null;

export function processTable(processes: WindowsProcess[]): ProcessTable;

export function stopWindowsRun(
  root: WindowsRun,
  system?: {
    read: () => WindowsProcess[] | null;
    stop: (targets: WindowsRun[]) => {
      gone: { pid: number; goneBy: string }[];
      alive: WindowsProcess[] | null;
    };
  },
): "stopped" | "not-running" | "still-running" | "unknown";
