import { posix } from "node:path";

const DEFAULT_FOLDER = {
  darwin: "Library/pnpm",
  linux: ".local/share/pnpm",
};

export function pnpmHomeEnv({ platform, env, home }) {
  const folder = DEFAULT_FOLDER[platform];
  if (folder === undefined || env.PNPM_HOME || env.XDG_DATA_HOME) return {};
  return { PNPM_HOME: posix.join(home, folder) };
}
