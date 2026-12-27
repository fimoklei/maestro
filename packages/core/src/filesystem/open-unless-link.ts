import type { FileHandle } from "node:fs/promises";
import { lstat } from "node:fs/promises";

export async function openUnlessLink(
  path: string,
  open: (path: string) => Promise<FileHandle>,
): Promise<FileHandle | null> {
  const handle = await open(path);
  if (await isFileAt(path, handle).catch(() => false)) {
    return handle;
  }
  await handle.close();
  return null;
}

async function isFileAt(path: string, handle: FileHandle): Promise<boolean> {
  const opened = await handle.stat({ bigint: true });
  const atPath = await lstat(path, { bigint: true });
  return (
    !atPath.isSymbolicLink() &&
    atPath.dev === opened.dev &&
    atPath.ino === opened.ino
  );
}
