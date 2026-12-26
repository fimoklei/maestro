type WorkerOptions = {
  env: Record<string, string | undefined>;
  platform: NodeJS.Platform;
  cores: number;
  slots: number;
  readPowerSource: () => string;
};

export function testMaxWorkers(options: WorkerOptions): number | undefined;

export function gitLaneMaxWorkers(options: WorkerOptions): number | undefined;

export const currentMaxWorkers: () => number | undefined;

export const currentGitLaneMaxWorkers: () => number | undefined;
