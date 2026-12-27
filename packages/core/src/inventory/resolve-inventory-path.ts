import { fromSystem } from "../filesystem/path-form";
import type { MaestroConfig } from "../registry/config-store";

export function resolveInventoryPath(
  config: MaestroConfig,
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): string | undefined {
  if (config.inventoryPath !== undefined) {
    return config.inventoryPath;
  }
  return env.MAESTRO_INVENTORY_PATH === undefined
    ? undefined
    : fromSystem(env.MAESTRO_INVENTORY_PATH, platform);
}
