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

type Command = { file: string; args: string[] };

export function machineReport(given: {
  readings: MachineReading[];
  startedAt: number;
  finishedAt: number;
}): string[];

export function runWithSamples(given: {
  command: Command;
  sampler?: Command;
  print?: (line: string) => void;
}): Promise<number>;
