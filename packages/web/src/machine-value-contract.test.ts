import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname);

const NOT_A_MACHINE_VALUE: Record<string, string> = {
  "ui/notice.tsx": "status glyph",
  "ui/fold-list.tsx": "status glyph",
  "ui/grouped-list.tsx": "status glyph",
  "ui/toast.tsx": "status glyph",
  "ui/actions-menu.tsx": "menu trigger glyph",
  "ui/field.tsx": "text box, which page translation skips",
  "ui/text-area-field.tsx": "text box, which page translation skips",
  "prompts/prompt-text.tsx": "prompt prose",
};

const productFiles = (): string[] =>
  readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .map((entry) => entry.split("\\").join("/"))
    .filter(
      (path) =>
        path.endsWith(".tsx") &&
        !path.endsWith(".test.tsx") &&
        !path.endsWith(".stories.tsx"),
    );

const openingTagAround = (source: string, index: number): string => {
  const start = source.lastIndexOf("<", index);
  const end = source.slice(index).search(/[^=]>/);
  return source.slice(start, end === -1 ? undefined : index + end + 2);
};

const monoTagsWithoutTranslate = (path: string): string[] => {
  const source = readFileSync(join(SRC, path), "utf8");
  return [...source.matchAll(/font-mono/g)]
    .map((match) => openingTagAround(source, match.index))
    .filter((tag) => !tag.includes("translate="));
};

describe("machine values", () => {
  it("keep a browser's page translation off every element Geist Mono sets", () => {
    const offenders = productFiles()
      .filter((path) => !(path in NOT_A_MACHINE_VALUE))
      .flatMap((path) =>
        monoTagsWithoutTranslate(path).map((tag) => `${path}: ${tag}`),
      );

    expect(offenders).toEqual([]);
  });

  it("list only files that still set Geist Mono", () => {
    const stale = Object.keys(NOT_A_MACHINE_VALUE).filter(
      (path) => monoTagsWithoutTranslate(path).length === 0,
    );

    expect(stale).toEqual([]);
  });
});
