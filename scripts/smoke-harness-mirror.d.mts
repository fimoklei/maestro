export interface HarnessMirror {
  env: Record<string, string>;
  warning: string | null;
}

export function mirrorHarness(input: {
  clone: string;
  bareDir: string;
  env: Record<string, string | undefined>;
}): HarnessMirror | null;
