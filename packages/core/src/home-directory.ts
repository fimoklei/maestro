import { homedir } from "node:os";
import { fromSystem, join } from "./filesystem/path-form";

export function resolveHomeDirectory(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): string {
  const named = platform === "win32" ? env.USERPROFILE : env.HOME;
  return fromSystem(named ?? homedir(), platform);
}

export function resolveMaestroHome(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): string {
  return env.MAESTRO_HOME === undefined
    ? join(fromSystem(homedir(), platform), ".maestro")
    : fromSystem(env.MAESTRO_HOME, platform);
}

export function resolveMaestroConfigPath(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): string {
  return join(resolveMaestroHome(env, platform), "config.json");
}

// apm edits the cwd's .gitignore even for -g, so a global deploy must run from
// a scratch dir, never a real repo.
export function resolveApmScratchCwd(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): string {
  return join(resolveMaestroHome(env, platform), ".apm-scratch");
}

export function resolveApmGlobalRoot(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): string {
  return join(resolveHomeDirectory(env, platform), ".apm");
}
