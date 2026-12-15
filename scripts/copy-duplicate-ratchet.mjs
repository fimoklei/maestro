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

export const BASELINE = "scripts/copy-duplicate-baseline.json";

const COPY_MODULE = /-copy[^/]*\.ts$|(?:^|\/)ui\/control-labels\.ts$/;
const NOT_PRODUCT = /\.test\.ts$|\.d\.ts$/;

const repoPath = (root, path) => relative(root, path).split(sep).join("/");

const isExported = (statement) =>
  statement.modifiers?.some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  ) ?? false;

function exportedStrings(path, file) {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.TS,
  );
  return source.statements
    .filter((statement) => ts.isVariableStatement(statement))
    .filter(isExported)
    .flatMap((statement) => statement.declarationList.declarations)
    .filter(
      (declaration) =>
        ts.isIdentifier(declaration.name) &&
        declaration.initializer !== undefined &&
        (ts.isStringLiteral(declaration.initializer) ||
          ts.isNoSubstitutionTemplateLiteral(declaration.initializer)),
    )
    .map((declaration) => ({
      text: declaration.initializer.text,
      exporter: `${file}:${declaration.name.text}`,
    }));
}

function exportersByText(root) {
  const web = join(root, "packages", "web", "src");
  const byText = new Map();
  const files = [...filesUnder(web)]
    .map((path) => ({ path, file: repoPath(root, path) }))
    .filter(({ file }) => COPY_MODULE.test(file) && !NOT_PRODUCT.test(file))
    .sort((a, b) => a.file.localeCompare(b.file));
  for (const { path, file } of files) {
    for (const { text, exporter } of exportedStrings(path, file)) {
      byText.set(text, [...(byText.get(text) ?? []), exporter]);
    }
  }
  return byText;
}

export function duplicateCopy(root) {
  return [...exportersByText(root)]
    .filter(([, exporters]) => exporters.length > 1)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([text, exporters]) => ({ text, exporters }));
}

const duplicateCounts = (root) =>
  Object.fromEntries(
    duplicateCopy(root).map(({ text, exporters }) => [text, exporters.length]),
  );

export function checkRatchet(root) {
  const byText = exportersByText(root);
  const baseline = readBaseline(root, BASELINE);
  const counts = Object.fromEntries(
    [...byText]
      .filter(([text, exporters]) => exporters.length > 1 || text in baseline)
      .map(([text, exporters]) => [text, exporters.length]),
  );
  return compareCounts({
    counts,
    baseline,
    allowedByDefault: 1,
    summary: (text, count, allowed) =>
      `${text}: ${count} exports, baseline ${allowed}`,
    details: (text) =>
      (byText.get(text) ?? []).map((exporter) => `  ${exporter}`),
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
    name: "copy-duplicate-ratchet",
    grownMessage:
      "two copy modules export the same text. Import the existing export, or move it to a shared ui copy module.",
    check: () => checkRatchet(root),
    update: () => writeBaseline(root, BASELINE, duplicateCounts(root)),
  });
}
