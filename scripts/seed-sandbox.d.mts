export interface SeedSandboxOptions {
  home: string;
  inventorySource: string;
  /** Bridged gh token; absent leaves the sandbox without git credentials. */
  githubToken?: string;
}

export interface SeededSandbox {
  /** Absolute path to the seeded inventory clone, or null when the source was absent. */
  inventory: string | null;
  candidates: string[];
  warnings: string[];
}

export function inventorySourceFor(
  env: Record<string, string | undefined>,
  home: string,
): string;

export function seedSandbox(options: SeedSandboxOptions): SeededSandbox;

export interface SeededPaths {
  inventory: string;
  firstRepo: string;
}

export function seededPaths(home: string): SeededPaths;

export const MARKER_FILE: string;

export function writeSmokeMarker(
  sandboxDir: string,
  marker: { launcherPid: number; startedAt: string | null },
): void;

export function processStartOf(pid: number): string | null;
