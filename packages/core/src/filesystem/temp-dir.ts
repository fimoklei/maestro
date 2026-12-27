import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fromSystem, join } from "./path-form";

export function makeTempDir(
  prefix: string,
  platform: NodeJS.Platform,
): Promise<string> {
  return mkdtemp(join(fromSystem(tmpdir(), platform), prefix));
}
