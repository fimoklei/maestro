export const TEST_QUEUE_PORT: number;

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

export function holdTestSlot(port: number): Promise<void>;
