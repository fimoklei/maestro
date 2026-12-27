type TestQueue = { port: number; limitMs: number };

export const TEST_QUEUE: TestQueue;

export function needsTestSlot(options: {
  env: Record<string, string | undefined>;
  argv: string[];
  interactive: boolean;
  isFile: (path: string) => boolean;
}): boolean;

export function takeTestSlot(options: {
  slot: { host: string; port: number };
  say: (line: string) => void;
  retryMs: number;
  limitMs: number;
}): Promise<() => Promise<unknown>>;

export function holdTestSlot(queue: TestQueue): Promise<void>;
