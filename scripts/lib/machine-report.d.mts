export type MachineReading = {
  at: string;
  cores: number;
  freeBytes: number;
  cpu: { idle: number; clock: number };
  disks: {
    name: string;
    idle: number;
    bytes: number;
    queue: number;
    clock: number;
  }[];
  processes: string[];
};

export type FailedReading = { at: string; problem: string };

export const INTERVAL_MS: number;

export function isMachineReading(
  reading: MachineReading | FailedReading,
): reading is MachineReading;

export function machineReport(given: {
  readings: (MachineReading | FailedReading)[];
  startedAt: number;
  finishedAt: number;
}): string[];
