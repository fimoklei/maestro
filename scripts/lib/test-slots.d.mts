export function testSlotCount(totalBytes: number): number;

export function needsTestSlot(options: {
  env: Record<string, string | undefined>;
  argv: string[];
  interactive: boolean;
}): boolean;

export function takeTestSlot(options: {
  slots: { host: string; port: number }[];
  roomForAnother: () => boolean;
  say: (line: string) => void;
  retryMs: number;
  limitMs: number;
}): Promise<() => Promise<unknown>>;

export function currentSlotCount(): number;

export function holdTestSlot(): Promise<void>;
