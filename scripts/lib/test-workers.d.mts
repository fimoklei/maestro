export const currentMaxWorkers: () => number | undefined;

export function testMaxWorkers(options: {
  env: Record<string, string | undefined>;
  platform: NodeJS.Platform;
  cores: number;
  slots: number;
  readPowerSource: () => string;
}): number | undefined;
