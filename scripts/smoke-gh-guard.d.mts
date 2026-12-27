export interface GhGuardOptions {
  sandboxDir: string;
  node?: string;
}

export function guardGhWrites(
  env: NodeJS.ProcessEnv,
  options: GhGuardOptions,
): boolean;
