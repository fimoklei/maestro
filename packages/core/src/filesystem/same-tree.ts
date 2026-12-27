import { createHash } from "node:crypto";
import type { FileSystemPort, RawDirEntry } from "../registry/file-system";
import { isSkillContent } from "../skill-content/skill-content";
import { type CopyTreeFsPort, readBytes } from "./copy-tree-fs";
import { bytesToLf } from "./line-endings";
import { join } from "./path-form";

export type SameTreeFs = Pick<FileSystemPort, "listRawEntries"> &
  Pick<CopyTreeFsPort, "describe" | "openFollowingLinks">;

const NOTHING: ReadonlySet<string> = new Set();

export async function sameTree(
  fs: SameTreeFs,
  left: string,
  right: string,
  exclude: ReadonlySet<string> = NOTHING,
): Promise<boolean> {
  return (await filesOnlyHeldInLf(fs, left, right, exclude))?.size === 0;
}

export async function filesOnlyHeldInLf(
  fs: SameTreeFs,
  copy: string,
  held: string,
  exclude: ReadonlySet<string> = NOTHING,
): Promise<ReadonlyMap<string, string> | null> {
  const [here, there] = await Promise.all([
    listing(fs, copy, exclude),
    listing(fs, held, exclude),
  ]);
  if (here === null || there === null || here.length !== there.length) {
    return null;
  }
  const onlyInLf = new Map<string, string>();
  for (const [index, entry] of here.entries()) {
    const twin = there[index];
    if (
      twin === undefined ||
      twin.name !== entry.name ||
      twin.isDirectory !== entry.isDirectory ||
      entry.isSymlink ||
      twin.isSymlink
    ) {
      return null;
    }
    const [inCopy, inHeld] = [join(copy, entry.name), join(held, entry.name)];
    if (entry.isDirectory) {
      const below = await filesOnlyHeldInLf(fs, inCopy, inHeld);
      if (below === null) {
        return null;
      }
      for (const [path, hash] of below) {
        onlyInLf.set(join(entry.name, path), hash);
      }
      continue;
    }
    const contents = await contentsOf(fs, inCopy, inHeld);
    if (contents === null) {
      return null;
    }
    const match = matchContent(contents.copy, contents.held);
    if (match === "differs") {
      return null;
    }
    if (match === "only-in-lf") {
      onlyInLf.set(entry.name, hashContent(contents.copy));
    }
  }
  return onlyInLf;
}

export function matchContent(
  copy: Buffer,
  held: Buffer,
): "same" | "only-in-lf" | "differs" {
  if (copy.equals(held)) {
    return "same";
  }
  return copy.equals(bytesToLf(held)) ? "only-in-lf" : "differs";
}

export const hashContent = (content: string | Buffer): string =>
  `sha256:${createHash("sha256").update(content).digest("hex")}`;

async function listing(
  fs: SameTreeFs,
  path: string,
  exclude: ReadonlySet<string>,
): Promise<RawDirEntry[] | null> {
  const entries = await fs.listRawEntries(path).catch(() => null);
  return entries === null
    ? null
    : entries
        .filter(
          (entry) => isSkillContent(entry.name) && !exclude.has(entry.name),
        )
        .sort((one, other) => one.name.localeCompare(other.name));
}

async function contentsOf(
  fs: SameTreeFs,
  copy: string,
  held: string,
): Promise<{ copy: Buffer; held: Buffer } | null> {
  const [here, there] = await Promise.all([
    fs.describe(copy),
    fs.describe(held),
  ]);
  if (
    here === null ||
    there === null ||
    here.kind !== "file" ||
    there.kind !== "file" ||
    here.executable !== there.executable
  ) {
    return null;
  }
  const [bytes, twin] = await Promise.all([
    readBytes(fs, copy),
    readBytes(fs, held),
  ]);
  return bytes === null || twin === null ? null : { copy: bytes, held: twin };
}
