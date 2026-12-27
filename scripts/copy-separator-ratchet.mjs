import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript-6";
import {
  compareCounts,
  readBaseline,
  runRatchet,
  writeBaseline,
} from "./lib/count-ratchet.mjs";
import { sourceFiles } from "./lib/source-files.mjs";

export const BASELINE = "scripts/copy-separator-baseline.json";

const SEPARATOR = /[·•¶§]|\s[|—–]\s/;
const SOURCE = /\.tsx?$/;
const NOT_PRODUCT =
  /\.(?:test|stories)\.tsx?$|test-helpers|test-utils|-fixture\.|\.d\.ts$/;
const BROWSER_TAB_TITLE = "packages/web/src/shell/document-title.ts";

const holdsText = (node) =>
  ts.isStringLiteral(node) ||
  ts.isNoSubstitutionTemplateLiteral(node) ||
  ts.isTemplateHead(node) ||
  ts.isTemplateMiddle(node) ||
  ts.isTemplateTail(node) ||
  ts.isJsxText(node);

function separatorsIn(file, text) {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = [];
  const visit = (node) => {
    const match = holdsText(node) ? SEPARATOR.exec(node.text) : null;
    if (match !== null) {
      const before = node.text.slice(0, match.index).split("\n").length - 1;
      const start = source.getLineAndCharacterOfPosition(
        node.getStart(source),
      ).line;
      found.push({ file, line: start + before + 1, text: node.text.trim() });
    }
    node.forEachChild(visit);
  };
  visit(source);
  return found;
}

export function separatorsInCopy(root) {
  return sourceFiles(root, {
    under: ["packages/web/src"],
    match: (file) =>
      SOURCE.test(file) &&
      !NOT_PRODUCT.test(file) &&
      file !== BROWSER_TAB_TITLE,
  }).flatMap(({ file, text }) => separatorsIn(file, text));
}

function countPerFile(separators) {
  const counts = {};
  for (const { file } of separators) counts[file] = (counts[file] ?? 0) + 1;
  return counts;
}

export function checkRatchet(root) {
  const separators = separatorsInCopy(root);
  return compareCounts({
    counts: countPerFile(separators),
    baseline: readBaseline(root, BASELINE),
    allowedByDefault: 0,
    summary: (file, count, allowed) =>
      `${file}: ${count} separators in copy, baseline ${allowed}`,
    details: (file) =>
      separators
        .filter((separator) => separator.file === file)
        .map(({ line, text }) => `${file}:${line}: ${text}`),
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = resolve(
    args.find((arg) => !arg.startsWith("--")) ??
      join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  runRatchet({
    argv: args,
    name: "copy-separator-ratchet",
    grownMessage:
      "a text joins words with a separator character. Give each part its own element and space them in the layout.",
    check: () => checkRatchet(root),
    update: () =>
      writeBaseline(root, BASELINE, countPerFile(separatorsInCopy(root))),
  });
}
