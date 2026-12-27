import { realpathSync } from "node:fs";
import { fromSystem, join, nameOf, parentOf } from "./path-form";

export function lenientRealpath(
  platform: NodeJS.Platform,
): (path: string) => string {
  const resolve = (path: string): string => {
    try {
      return fromSystem(realpathSync.native(path), platform);
    } catch {
      const parent = parentOf(path);
      return parent === path ? path : join(resolve(parent), nameOf(path));
    }
  };
  return (path) => resolve(fromSystem(path, platform));
}
