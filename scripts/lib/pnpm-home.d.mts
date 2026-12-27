export function pnpmHomeEnv(options: {
  platform: string;
  env: Record<string, string | undefined>;
  home: string;
}): { PNPM_HOME?: string };
