import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = import.meta.dirname;

const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((entry) => entry.split("\\").join("/"))
  .filter(
    (file) => /\.tsx?$/.test(file) && !/\.(test|stories)\.tsx?$/.test(file),
  )
  .map((file) => ({ file, text: readFileSync(join(SRC, file), "utf8") }));

const folderOf = (file: string) => file.split("/")[0];

const TABLE_SCREEN_FOLDERS = new Set(
  sources
    .filter(
      ({ file, text }) =>
        !file.startsWith("ui/") && /<TableScreen\b/.test(text),
    )
    .map(({ file }) => folderOf(file)),
);

const PANE_OPEN_CALL = /(?<![\w.])open\(|\b(?:screen|state|table)\.open\(/;

const OPENER_SITE = /\buse(?:Layout)?Effect\(|\bon(?:Success|Error|Settled):/g;

const expressionAt = (text: string, from: number): string => {
  let depth = 0;
  for (let at = from; at < text.length; at++) {
    const char = text.charAt(at);
    if ("([{".includes(char)) depth++;
    else if (")]}".includes(char)) {
      if (depth === 0) return text.slice(from, at);
      depth--;
    } else if (char === "," && depth === 0) return text.slice(from, at);
  }
  return text.slice(from);
};

const definitionOf = (text: string, name: string): string => {
  const found = new RegExp(
    `\\b(?:const|let|function)\\s+${name}\\b\\s*=?`,
  ).exec(text);
  return found === null
    ? ""
    : expressionAt(text, found.index + found[0].length);
};

const opensAPane = (text: string, expression: string): boolean => {
  const named = /^\s*([A-Za-z_$][\w$]*)\s*$/.exec(expression)?.[1];
  return PANE_OPEN_CALL.test(
    named === undefined ? expression : definitionOf(text, named),
  );
};

describe("every table screen", () => {
  it("is found in each folder that holds one", () => {
    expect([...TABLE_SCREEN_FOLDERS].sort()).toEqual([
      "deploy-state",
      "harness",
      "prompts",
      "registry",
      "skills",
    ]);
  });

  it("opens a row from no effect and no write handler of its own", () => {
    const openers = sources
      .filter(({ file }) => TABLE_SCREEN_FOLDERS.has(folderOf(file)))
      .flatMap(({ file, text }) =>
        [...text.matchAll(OPENER_SITE)]
          .filter((found) =>
            opensAPane(text, expressionAt(text, found.index + found[0].length)),
          )
          .map((found) => `${file}: ${found[0]}`),
      );

    expect(openers).toEqual([]);
  });
});
