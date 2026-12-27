import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sourceFiles } from "../../scripts/lib/source-files.mjs";
import { makeSourceTree, plantIn } from "../helpers/source-tree";

let root: string;

beforeEach(() => {
  root = makeSourceTree("source-files");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const git = (...args: string[]) =>
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      ...args,
    ],
    { cwd: root, stdio: "pipe" },
  );

const anyFile = () => true;

describe("sourceFiles", () => {
  it("gives the matching files under the named folders with their text, sorted by file", () => {
    plantIn(root, "tests/b.ts", "b");
    plantIn(root, "packages/web/src/deep/a.ts", "a");
    plantIn(root, "packages/web/src/deep/a.css", "css");
    plantIn(root, "packages/web/src-other/c.ts", "c");
    plantIn(root, "docs/d.ts", "d");

    expect(
      sourceFiles(root, {
        under: ["tests", "packages/web/src"],
        match: (file) => file.endsWith(".ts"),
      }),
    ).toEqual([
      { file: "packages/web/src/deep/a.ts", text: "a" },
      { file: "tests/b.ts", text: "b" },
    ]);
  });

  it("gives no files for a folder that does not exist", () => {
    plantIn(root, "tests/b.ts", "b");

    expect(sourceFiles(root, { under: ["packages"], match: anyFile })).toEqual(
      [],
    );
  });

  it("gives a file in a merge conflict once", () => {
    git("checkout", "-q", "-b", "ours");
    plantIn(root, "tests/b.ts", "base\n");
    git("add", "-A");
    git("commit", "-q", "-m", "base");
    git("checkout", "-q", "-b", "theirs");
    plantIn(root, "tests/b.ts", "theirs\n");
    git("commit", "-q", "-a", "-m", "theirs");
    git("checkout", "-q", "ours");
    plantIn(root, "tests/b.ts", "ours\n");
    git("commit", "-q", "-a", "-m", "ours");
    expect(() => git("merge", "theirs")).toThrow();

    expect(
      sourceFiles(root, { under: ["tests"], match: anyFile }).map(
        ({ file }) => file,
      ),
    ).toEqual(["tests/b.ts"]);
  });

  it("throws outside a git repository", () => {
    const folder = mkdtempSync(join(tmpdir(), "maestro-source-files-no-git-"));
    try {
      plantIn(folder, "tests/b.ts", "b");

      expect(() =>
        sourceFiles(folder, { under: ["tests"], match: anyFile }),
      ).toThrow();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
