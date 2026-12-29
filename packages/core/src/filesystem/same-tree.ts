import type { FileSystemPort, RawDirEntry } from "../registry/file-system";
import {
  type FileContent,
  fileContent,
  isSkillContent,
  type SkillFiles,
  sameBytes,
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
  landed: (folder: string, files: SkillFiles) => Promise<SkillFiles | null>,
  exclude: ReadonlySet<string> = NOTHING,
): Promise<boolean> {
  const [one, other] = await Promise.all([
    readSkillFolder(fs, left, exclude),
    readSkillFolder(fs, right, exclude),
  ]);
  if (
    one === null ||
    other === null ||
    !sameExecutableBits(one, other) ||
    one.folders.size !== other.folders.size ||
    ![...one.folders].every((folder) => other.folders.has(folder))
  ) {
    return false;
  }
  if (sameBytes(one.files, other.files)) {
    return true;
  }
  const [oneLanded, otherLanded] = await Promise.all([
    landed(left, one.files),
    landed(right, other.files),
  ]);
  return (
    oneLanded !== null &&
    otherLanded !== null &&
    sameBytes(oneLanded, otherLanded)
  );
}

type SkillFolder = {
  files: SkillFiles;
  executables: ReadonlySet<string>;
  folders: ReadonlySet<string>;
};

export const sameExecutableBits = (
  one: SkillFolder,
  other: SkillFolder,
): boolean =>
  [...one.files.files.keys()].every(
    (path) =>
      !other.files.files.has(path) ||
      one.executables.has(path) === other.executables.has(path),
  );

export async function readSkillFolder(
  fs: SameTreeFs,
  root: string,
  exclude: ReadonlySet<string>,
): Promise<SkillFolder | null> {
  const contents = new Map<string, FileContent>();
  const executables = new Set<string>();
  const folders = new Set<string>();
  const walk = async (
    below: string,
    skipped: ReadonlySet<string>,
  ): Promise<boolean> => {
    const entries = await listing(fs, join(root, below), skipped);
    if (entries === null) {
      return false;
    }
    for (const entry of entries) {
      const path = join(below, entry.name);
      if (entry.isSymlink) {
        return false;
      }
      if (entry.isDirectory) {
        folders.add(path);
        if (!(await walk(path, NOTHING))) {
          return false;
        }
        continue;
      }
      const facts = await fs.describe(join(root, path));
      const bytes = await readBytes(fs, join(root, path));
      if (facts?.kind !== "file" || bytes === null) {
        return false;
      }
      contents.set(path, fileContent(bytes));
      if (facts.executable) {
        executables.add(path);
      }
    }
    return true;
  };
  return (await walk("", exclude))
    ? { files: skillFiles(contents), executables, folders }
    : null;
}

async function listing(
  fs: SameTreeFs,
  path: string,
  exclude: ReadonlySet<string>,
): Promise<RawDirEntry[] | null> {
  const entries = await fs.listRawEntries(path).catch(() => null);
  return entries === null
    ? null
    : entries.filter(
        (entry) => isSkillContent(entry.name) && !exclude.has(entry.name),
      );
}
