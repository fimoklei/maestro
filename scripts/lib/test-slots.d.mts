type TestQueue = { ports: number[]; limitMs: number };

export function testQueue(platform: NodeJS.Platform): TestQueue;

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
}): Promise<() => Promise<unknown>>;

export function holdTestSlot(queue: TestQueue): Promise<void>;
