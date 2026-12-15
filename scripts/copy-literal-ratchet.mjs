import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript-6";
import { filesUnder } from "./lib/comments.mjs";
import {
  compareCounts,
  readBaseline,
  runRatchet,
  writeBaseline,
} from "./lib/count-ratchet.mjs";

export const BASELINE = "scripts/copy-literal-baseline.json";

const COPY_PROPS = new Set([
  "label",
  "header",
  "heading",
  "title",
  "description",
  "placeholder",
  "aria-label",
  "message",
  "detail",
]);
const HAS_LETTER = /[A-Za-z]/;
const SOURCE = /\.tsx?$/;
const NOT_PRODUCT =
  /\.(?:test|stories)\.tsx?$|test-helpers|test-utils|-fixture\.|\.d\.ts$/;
const COPY_MODULE = /-copy[^/]*\.ts$|(?:^|\/)ui\/control-labels\.ts$/;

const repoPath = (root, path) => relative(root, path).split(sep).join("/");

const propName = (name) =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;

function literalText(node) {
  if (node === undefined) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  if (ts.isJsxExpression(node)) return literalText(node.expression);
  return null;
}

function stringsIn(path, text) {
  const source = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = [];
  const add = (at, value) => {
    if (HAS_LETTER.test(value)) {
      const line = source.getLineAndCharacterOfPosition(at).line + 1;
      found.push({ at, line, text: value.trim() });
    }
  };
  const visit = (node) => {
    if (ts.isJsxAttribute(node) && COPY_PROPS.has(node.name.getText(source))) {
      const value = literalText(node.initializer);
      if (value !== null) add(node.getStart(source), value);
    } else if (
      ts.isPropertyAssignment(node) &&
      COPY_PROPS.has(propName(node.name))
    ) {
      const value = literalText(node.initializer);
      if (value !== null) add(node.getStart(source), value);
    } else if (ts.isJsxText(node)) {
      const lead = node.text.length - node.text.trimStart().length;
      add(node.getStart(source) + lead, node.text);
    }
    node.forEachChild(visit);
  };
  visit(source);
  return found.sort((a, b) => a.at - b.at);
}

export function hardCodedCopy(root) {
  const web = join(root, "packages", "web", "src");
  return [...filesUnder(web)]
    .map((path) => ({ path, file: repoPath(root, path) }))
    .filter(
      ({ file }) =>
        SOURCE.test(file) && !NOT_PRODUCT.test(file) && !COPY_MODULE.test(file),
    )
    .sort((a, b) => a.file.localeCompare(b.file))
    .flatMap(({ path, file }) =>
      stringsIn(path, readFileSync(path, "utf8")).map(({ line, text }) => ({
        file,
        line,
        text,
      })),
    );
}

function countStrings(strings) {
  const counts = {};
  for (const { file } of strings) counts[file] = (counts[file] ?? 0) + 1;
  return counts;
}

export function checkRatchet(root) {
  const strings = hardCodedCopy(root);
  return compareCounts({
    counts: countStrings(strings),
    baseline: readBaseline(root, BASELINE),
    allowedByDefault: 0,
    summary: (file, count, allowed) =>
      `${file}: ${count} hard-coded strings, baseline ${allowed}`,
    details: (file) =>
      strings
        .filter((string) => string.file === file)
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
    name: "copy-literal-ratchet",
    grownMessage:
      "a component spells out a label, heading or text. Export it from the feature's copy module and import it.",
    check: () => checkRatchet(root),
    update: () =>
      writeBaseline(root, BASELINE, countStrings(hardCodedCopy(root))),
  });
}
