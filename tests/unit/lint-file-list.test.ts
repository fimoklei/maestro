import { readFileSync } from "node:fs";
import { join, posix, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LINT_STEPS } from "../../scripts/lint.mjs";

const REPO = resolve(import.meta.dirname, "../..");
const WALKS_FOLDERS = /\b(?:readDirectory|(?:readdir|opendir|glob)(?:Sync)?)\b/;
const IMPORTED = /(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g;
const LIST_FIXED_DOCUMENT_FOLDERS = [
  "scripts/doc-paths-guard.mjs",
  "scripts/rules-guard.mjs",
];

const textOf = (file: string) => readFileSync(join(REPO, file), "utf8");

function lintScripts(): string[] {
  const found = new Set(
    LINT_STEPS.map(({ args }) => args[0] ?? "").filter((file) =>
      file.startsWith("scripts/"),
    ),
  );
  for (const file of found) {
    for (const [, target] of textOf(file).matchAll(IMPORTED)) {
      const imported = posix.join(posix.dirname(file), target ?? "");
      if (imported.startsWith("scripts/")) found.add(imported);
    }
  }
  return [...found].sort();
}

describe("the files a lint step scans", () => {
  it("come from git's list: no lint script or helper walks source folders", () => {
    expect(
      lintScripts().filter((file) => WALKS_FOLDERS.test(textOf(file))),
    ).toEqual(LIST_FIXED_DOCUMENT_FOLDERS);
  });

  it("are checked in the helpers a lint script imports as well", () => {
    expect(lintScripts()).toEqual(
      expect.arrayContaining([
        "scripts/comment-guard.mjs",
        "scripts/lib/source-files.mjs",
        "scripts/lib/repo-files.mjs",
      ]),
    );
  });
});
