import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REFUSED = [
  "The tests did not start: this Windows account may not create symlinks.",
  "Turn on Developer Mode in the Windows settings, then run the tests again.",
  "To open that settings page, run: start ms-settings:developers",
].join("\n");

export async function requireSymlinkRights({
  env,
  platform,
  createSymlink,
}: {
  env: Record<string, string | undefined>;
  platform: NodeJS.Platform;
  createSymlink: () => Promise<void>;
}): Promise<void> {
  if (platform !== "win32" || env.CI) return;
  try {
    await createSymlink();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EPERM") throw error;
    const refusal = new Error(REFUSED);
    refusal.stack = REFUSED;
    throw refusal;
  }
}

async function createThrowawaySymlink(): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "maestro-symlink-probe-"));
  try {
    await symlink("target", join(root, "link"), "file");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

export const setup = (): Promise<void> =>
  requireSymlinkRights({
    env: process.env,
    platform: process.platform,
    createSymlink: createThrowawaySymlink,
  });
