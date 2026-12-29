import type { FileSystemPort, RawDirEntry } from "../registry/file-system";
import {
  compareSkillTrees,
  exactTree,
  type FileContent,
  fileContent,
  isSkillContent,
  type SkillFiles,
  skillFiles,
} from "../skill-content/skill-content";
import { type CopyTreeFsPort, readBytes } from "./copy-tree-fs";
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
  const pair = await readTwinTrees(fs, left, right, exclude);
  return (
    pair !== null &&
    compareSkillTrees(exactTree(pair.left), exactTree(pair.right)) === "same"
  );
}

export async function readTwinTrees(
  fs: SameTreeFs,
  left: string,
  right: string,
  exclude: ReadonlySet<string> = NOTHING,
): Promise<{ left: SkillFiles; right: SkillFiles } | null> {
  const twins = await twinFiles(fs, left, right, exclude);
  return twins === null
    ? null
    : {
        left: skillFiles(twins.map((twin) => [twin.path, twin.left])),
        right: skillFiles(twins.map((twin) => [twin.path, twin.right])),
      };
}

type TwinFile = { path: string; left: FileContent; right: FileContent };

async function twinFiles(
  fs: SameTreeFs,
  left: string,
  right: string,
  exclude: ReadonlySet<string>,
): Promise<TwinFile[] | null> {
  const [here, there] = await Promise.all([
    listing(fs, left, exclude),
    listing(fs, right, exclude),
  ]);
  if (here === null || there === null || here.length !== there.length) {
    return null;
  }
  const twins: TwinFile[] = [];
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
    const [inLeft, inRight] = [join(left, entry.name), join(right, entry.name)];
    if (entry.isDirectory) {
      const below = await twinFiles(fs, inLeft, inRight, NOTHING);
      if (below === null) {
        return null;
      }
      twins.push(
        ...below.map((file) => ({
          ...file,
          path: join(entry.name, file.path),
        })),
      );
      continue;
    }
    const contents = await contentsOf(fs, inLeft, inRight);
    if (contents === null) {
      return null;
    }
    twins.push({ path: entry.name, ...contents });
  }
  return twins;
}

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
  left: string,
  right: string,
): Promise<Pick<TwinFile, "left" | "right"> | null> {
  const [here, there] = await Promise.all([
    fs.describe(left),
    fs.describe(right),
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
    readBytes(fs, left),
    readBytes(fs, right),
  ]);
  return bytes === null || twin === null
    ? null
    : { left: fileContent(bytes), right: fileContent(twin) };
}
