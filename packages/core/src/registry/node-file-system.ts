import {
  lstat,
  mkdir,
  readdir,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { hasErrnoCode } from "../filesystem/errno";
import { fromSystem, parentOf } from "../filesystem/path-form";
import type { FileStamp, FileSystemPort, RawDirEntry } from "./file-system";
import { replaceFile } from "./replace-file";

let writeCounter = 0;

async function readdirOrEmpty<T>(op: () => Promise<T[]>): Promise<T[]> {
  try {
    return await op();
  } catch (error) {
    if (hasErrnoCode(error, "ENOENT")) {
      return [];
    }
    throw error;
  }
}

export class NodeFileSystem implements FileSystemPort {
  private readonly platform: NodeJS.Platform;

  constructor(platform: NodeJS.Platform) {
    this.platform = platform;
  }

  async realpath(path: string): Promise<string> {
    return fromSystem(await realpath(path), this.platform);
  }

  async isDirectory(path: string): Promise<boolean> {
    try {
      return (await stat(path)).isDirectory();
    } catch {
      return false;
    }
  }

  async isDirectoryEntry(path: string): Promise<boolean> {
    try {
      return (await lstat(path)).isDirectory();
    } catch {
      return false;
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      await lstat(path);
      return true;
    } catch {
      return false;
    }
  }

  async isFileEntry(path: string): Promise<boolean> {
    try {
      return (await lstat(path)).isFile();
    } catch {
      return false;
    }
  }

  async readFile(path: string): Promise<string | null> {
    try {
      return await readFile(path, "utf8");
    } catch (error) {
      if (hasErrnoCode(error, "ENOENT")) {
        return null;
      }
      throw error;
    }
  }

  async stamp(path: string): Promise<FileStamp | null> {
    try {
      const { mtimeMs, size } = await stat(path);
      return { modifiedMs: mtimeMs, size };
    } catch (error) {
      if (hasErrnoCode(error, "ENOENT")) {
        return null;
      }
      throw error;
    }
  }

  async listRawEntries(path: string): Promise<RawDirEntry[]> {
    const entries = await readdirOrEmpty(() =>
      readdir(path, { withFileTypes: true }),
    );
    return entries.map((e) => ({
      name: e.name,
      isDirectory: e.isDirectory(),
      isSymlink: e.isSymbolicLink(),
    }));
  }

  async writeFile(path: string, contents: string): Promise<void> {
    await mkdir(parentOf(path), { recursive: true });
    const tmp = `${path}.tmp-${process.pid}-${writeCounter++}`;
    try {
      await writeFile(tmp, contents, "utf8");
      await replaceFile(tmp, path, this.platform);
    } catch (error) {
      await rm(tmp, { force: true }).catch(() => {});
      throw error;
    }
  }

  async createNewFile(path: string, contents: string): Promise<boolean> {
    await mkdir(parentOf(path), { recursive: true });
    try {
      await writeFile(path, contents, { encoding: "utf8", flag: "wx" });
      return true;
    } catch (error) {
      if (hasErrnoCode(error, "EEXIST")) {
        return false;
      }
      throw error;
    }
  }

  async remove(path: string): Promise<void> {
    await rm(path, { recursive: true, force: true });
  }

  async ensureDir(path: string): Promise<void> {
    await mkdir(path, { recursive: true });
  }
}
