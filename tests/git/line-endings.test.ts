import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { convertToLf, filesWithoutLf } from "../../scripts/line-endings.mjs";
import { preparedTree } from "../helpers/prepared-tree";

const repo = resolve(import.meta.dirname, "../..");
const script = join(repo, "scripts/line-endings.mjs");
const binary = Buffer.from([0, 13, 10, 0, 255, 13, 10]);

let root: string;
let source: string;
let clone: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      ...args,
    ],
    { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );

const commit = (message: string) => {
  git(source, "add", ".");
  git(source, "commit", "-q", "-m", message);
};

const windowsClone = () => {
  git(root, "clone", "-q", "-c", "core.autocrlf=true", source, clone);
};

const read = (path: string) => readFileSync(join(clone, path), "utf8");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-line-endings-"));
  source = join(root, "source");
  clone = join(root, "clone");
  mkdirSync(source);
  git(source, "init", "-q", "-b", "main");
  git(source, "config", "core.autocrlf", "false");
  for (const name of ["kept", "staged", "edited", "deleted", "naïve name"])
    writeFileSync(join(source, `${name}.md`), "één\ntwo\n");
  writeFileSync(join(source, "image.bin"), binary);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("a Windows clone with git's default settings", () => {
  it("gets LF in its text files and unchanged binary files", () => {
    cpSync(join(repo, ".gitattributes"), join(source, ".gitattributes"));
    commit("files");
    windowsClone();

    expect(read("kept.md")).toBe("één\ntwo\n");
    expect(readFileSync(join(clone, "image.bin"))).toEqual(binary);
    expect(filesWithoutLf(clone)).toEqual([]);
  });
});

describe("an existing Windows clone that pulls the line-ending setting", () => {
  const prepare = preparedTree();

  beforeEach(async () => {
    await prepare(root, async () => {
      commit("files");
      windowsClone();
      cpSync(join(repo, ".gitattributes"), join(source, ".gitattributes"));
      commit("line endings");

      writeFileSync(join(clone, "staged.md"), "één\r\nstaged\r\n");
      git(clone, "add", "staged.md");
      writeFileSync(join(clone, "edited.md"), "één\r\nedited\r\n");
      rmSync(join(clone, "deleted.md"));
      writeFileSync(join(clone, "untracked.md"), "new\r\n");
      git(clone, "pull", "-q", "--ff-only");
    });
  });

  it("keeps CRLF until it converts", () => {
    expect(filesWithoutLf(clone)).toEqual([
      "edited.md",
      "kept.md",
      "naïve name.md",
      "staged.md",
    ]);
  });

  it("converts every tracked text file and keeps staged, unstaged, deleted and untracked work", () => {
    convertToLf(clone);

    expect(filesWithoutLf(clone)).toEqual([]);
    expect(read("kept.md")).toBe("één\ntwo\n");
    expect(read("naïve name.md")).toBe("één\ntwo\n");
    expect(read("staged.md")).toBe("één\nstaged\n");
    expect(read("edited.md")).toBe("één\nedited\n");
    expect(read("untracked.md")).toBe("new\r\n");
    expect(readFileSync(join(clone, "image.bin"))).toEqual(binary);
    expect(git(clone, "show", ":staged.md")).toBe("één\nstaged\n");
    expect(git(clone, "status", "--porcelain").trimEnd().split("\n")).toEqual([
      " D deleted.md",
      " M edited.md",
      "M  staged.md",
      "?? untracked.md",
    ]);
  });

  it("finishes a conversion that stopped before git knew about it", () => {
    writeFileSync(join(clone, "kept.md"), "één\ntwo\n");

    convertToLf(clone);

    expect(git(clone, "status", "--porcelain")).not.toContain("kept.md");
  });

  it("keeps a file's staged and later unstaged edits apart", () => {
    writeFileSync(join(clone, "staged.md"), "één\r\nlater\r\n");

    convertToLf(clone);

    expect(read("staged.md")).toBe("één\nlater\n");
    expect(git(clone, "show", ":staged.md")).toBe("één\nstaged\n");
  });

  it("fails the check and names the files; --fix says how many it converted", () => {
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [script, ...args], {
        cwd: clone,
        encoding: "utf8",
      });

    const before = run(clone);
    expect(before.status).toBe(1);
    expect(before.stdout).toContain("kept.md\n");

    const fix = run("--fix", clone);
    expect(fix.status).toBe(0);
    expect(fix.stdout).toBe("line-endings: 4 files now have LF\n");
  });
});
