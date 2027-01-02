import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript-6";
import { sourceFiles } from "./lib/source-files.mjs";

export const BASELINE = "scripts/typed-response-baseline.json";

const MAY_BUILD_RESPONSE = /jsonResponse|stubResponse|\\u/;

function isConstAssertion(node) {
  return (
    ts.isAsExpression(node) &&
    ts.isTypeReferenceNode(node.type) &&
    ts.isIdentifier(node.type.typeName) &&
    node.type.typeName.text === "const"
  );
}

function unwrapped(node) {
  return isConstAssertion(node) || ts.isParenthesizedExpression(node)
    ? unwrapped(node.expression)
    : node;
}

function isUntypedLiteral(node) {
  return ts.isObjectLiteralExpression(unwrapped(node));
}

function testTable(callback) {
  const run = callback.parent;
  if (!ts.isCallExpression(run) || !ts.isCallExpression(run.expression)) return;
  const { expression: each, arguments: args } = run.expression;
  if (!ts.isPropertyAccessExpression(each) || each.name.text !== "each") return;
  const [table] = args;
  return table && isConstAssertion(table) ? table.expression : table;
}

function isUntypedColumn(callback, column) {
  const table = testTable(callback);
  return (
    table !== undefined &&
    ts.isArrayLiteralExpression(table) &&
    table.elements.some(
      (row) =>
        ts.isObjectLiteralExpression(row) &&
        row.properties.some(
          (cell) =>
            ts.isPropertyAssignment(cell) &&
            cell.name.getText() === column &&
            isUntypedLiteral(cell.initializer),
        ),
    )
  );
}

function parameterBinding(callback, name) {
  for (const { name: pattern, type } of callback.parameters) {
    if (ts.isIdentifier(pattern) && pattern.text === name)
      return { untyped: false };
    if (!ts.isObjectBindingPattern(pattern)) continue;
    const element = pattern.elements.find(
      (candidate) =>
        ts.isIdentifier(candidate.name) && candidate.name.text === name,
    );
    if (element === undefined) continue;
    const column = (element.propertyName ?? element.name).getText();
    return {
      untyped: type === undefined && isUntypedColumn(callback, column),
    };
  }
}

function variableBinding(block, name) {
  for (const statement of block.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const { name: declared, type, initializer } of statement
      .declarationList.declarations) {
      if (!ts.isIdentifier(declared) || declared.text !== name) continue;
      return {
        untyped:
          type === undefined &&
          initializer !== undefined &&
          isUntypedLiteral(initializer),
      };
    }
  }
}

function isUntypedVariable(use) {
  for (let scope = use.parent; scope !== undefined; scope = scope.parent) {
    let binding;
    if (ts.isSourceFile(scope) || ts.isBlock(scope))
      binding = variableBinding(scope, use.text);
    else if (ts.isFunctionLike(scope))
      binding = parameterBinding(scope, use.text);
    if (binding !== undefined) return binding.untyped;
  }
  return false;
}

function stubbedBody(argument) {
  const answer = unwrapped(argument);
  if (!ts.isObjectLiteralExpression(answer)) return;
  for (const property of answer.properties) {
    if (property.name?.getText() !== "body") continue;
    if (ts.isShorthandPropertyAssignment(property)) return property.name;
    if (ts.isPropertyAssignment(property)) return property.initializer;
  }
}

function handBuiltBody(node) {
  if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return;
  const [argument] = node.arguments;
  if (argument === undefined) return;
  if (node.expression.text === "jsonResponse") return argument;
  if (node.expression.text === "stubResponse") return stubbedBody(argument);
}

export function untypedResponses(path, text) {
  if (!MAY_BUILD_RESPONSE.test(text)) return 0;
  const source = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  let count = 0;
  const visit = (node) => {
    const body = handBuiltBody(node);
    if (
      body !== undefined &&
      (ts.isIdentifier(body) ? isUntypedVariable(body) : isUntypedLiteral(body))
    )
      count += 1;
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
