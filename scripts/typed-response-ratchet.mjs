import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript-6";
import { sourceFiles } from "./lib/source-files.mjs";

export const BASELINE = "scripts/typed-response-baseline.json";

const MAY_CALL_JSON_RESPONSE = /jsonResponse|\\u/;

export function untypedResponses(path, text) {
  if (!MAY_CALL_JSON_RESPONSE.test(text)) return 0;
  const source = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    false,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  let count = 0;
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "jsonResponse" &&
      node.arguments.length > 0 &&
      ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      count += 1;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return count;
}

export function countUntypedResponses(root) {
  const counts = {};
  const files = sourceFiles(root, {
    under: ["packages/web/src"],
    match: (file) => /\.tsx?$/.test(file),
  });
  for (const { file, text } of files) {
    const count = untypedResponses(file, text);
    if (count > 0) counts[file] = count;
  }
  return counts;
}

function readBaseline(root) {
  try {
    return JSON.parse(readFileSync(join(root, BASELINE), "utf8"));
  } catch {
    return {};
  }
}

export function checkRatchet(root) {
  const counts = countUntypedResponses(root);
  const baseline = readBaseline(root);
  const files = [
    ...new Set([...Object.keys(counts), ...Object.keys(baseline)]),
  ];
  return files.sort().flatMap((file) => {
    const count = counts[file] ?? 0;
    const allowed = baseline[file] ?? 0;
    if (count === allowed) return [];
    const stale = count < allowed ? " (stale)" : "";
    return [`${file}: ${count} untyped responses, baseline ${allowed}${stale}`];
  });
}

function writeBaseline(root, counts) {
  const sorted = Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(join(root, BASELINE), `${JSON.stringify(sorted, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = resolve(
    args.find((arg) => !arg.startsWith("--")) ??
      join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  const update = args.includes("--update");
  const offenders = checkRatchet(root);
  const grown = offenders.filter((line) => !line.endsWith("(stale)"));
  for (const offender of update ? grown : offenders) console.log(offender);

  if (grown.length > 0) {
    console.error(
      `typed-response-ratchet: ${grown.length} files gained untyped server responses. Type each hand-built body: jsonResponse({ … } satisfies <its @maestro/core type>).`,
    );
    process.exitCode = 1;
  } else if (update) {
    writeBaseline(root, countUntypedResponses(root));
  } else if (offenders.length > 0) {
    console.error(
      `typed-response-ratchet: ${offenders.length} files have fewer untyped responses than the baseline. Run \`pnpm typed-response-ratchet --update\` to lock the drop in.`,
    );
    process.exitCode = 1;
  }
}
