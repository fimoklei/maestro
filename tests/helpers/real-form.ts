import { realpath } from "node:fs/promises";
import { fromSystem } from "../../packages/core/src/filesystem/path-form";

export const realForm = async (path: string): Promise<string> =>
  fromSystem(await realpath(path), process.platform);
