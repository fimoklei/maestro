export interface WaitResult {
  ready: boolean;
  waitedMs: number;
}

export function waitForCockpit(input: {
  probe: () => Promise<boolean>;
  timeoutMs?: number;
  intervalMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<WaitResult>;

export interface SmokeMarker {
  launcherPid: number;
  startedAt: string;
}

/** Null when the sandbox holds no marker worth trusting. */
export function readSmokeMarker(sandboxDir: string): SmokeMarker | null;

export interface IdentityDecision {
  ok: boolean;
  reason?: string;
}

export interface PortHolders {
  port: number;
  pids: number[];
}

interface Processes {
  parentOf: (pid: number) => number | null;
  startOf: (pid: number) => string | null;
}

export function identifySmokeInstance(
  input: {
    marker: SmokeMarker | null;
    holders: PortHolders[];
  } & Processes,
): IdentityDecision;

export function processesWhenAsked(list: () => Processes): Processes;

export interface SeedReport {
  primitiveCount: number;
  repoCount: number;
}

export function seedCockpit(input: {
  request: (
    path: string,
    body: unknown,
  ) => Promise<{ status: number; body: unknown }>;
  inventoryPath: string;
  repoPath: string;
}): Promise<SeedReport>;
