type TestQueue = { ports: number[]; limitMs: number };

export function testQueue(platform: NodeJS.Platform): TestQueue;

export function waitLimit(options: {
  env: Record<string, string | undefined>;
  limitMs: number;
  now: number;
}): { limitMs: number; givesUp: boolean };

export function needsTestSlot(options: {
  env: Record<string, string | undefined>;
  argv: string[];
  interactive: boolean;
  isFile: (path: string) => boolean;
}): boolean;

export function takeTestSlot(options: {
  slots: { host: string; port: number }[];
  say: (line: string) => void;
  retryMs: number;
  limitMs: number;
  givesUp: boolean;
}): Promise<(() => Promise<unknown>) | null>;

export function holdTestSlot(queue: TestQueue): Promise<void>;
