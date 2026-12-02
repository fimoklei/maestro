import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const PRIVATE_NAME = /agent[-_]harness/i;
const SKIPPED_DIRS = new Set([
  "node_modules",
  "dist",
  "coverage",
  "storybook-static",
  ".git",
  ".logs",
  ".maestro-sandbox",
]);
const SKIPPED_PATHS = new Set([join(".claude", "worktrees")]);
const ALLOWED_FILES = new Set([
  "scripts/private-name-guard.mjs",
  "tests/fixtures/apm.lock.global-two-tool.yaml",
]);

function* filesUnder(root, dir = root) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        !SKIPPED_DIRS.has(entry.name) &&
        !SKIPPED_PATHS.has(relative(root, path))
      ) {
        yield* filesUnder(root, path);
      }
    } else if (entry.isFile()) {
      yield path;
    }
  }
}

function textOf(path) {
  const content = readFileSync(path);
  return content.includes(0) ? null : content.toString("utf8");
}

export function findOffenders(root) {
  const offenders = [];
  for (const path of filesUnder(root)) {
    const name = relative(root, path).split(sep).join("/");
    if (ALLOWED_FILES.has(name)) continue;
    const text = textOf(path);
    if (text === null) continue;
    text.split("\n").forEach((line, index) => {
      if (PRIVATE_NAME.test(line)) {
        offenders.push(`${name}:${index + 1}: names the private Harness`);
      }
    });
  }
  return offenders;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  const offenders = findOffenders(root);
  if (offenders.length > 0) {
    console.log(offenders.join("\n"));
    process.exitCode = 1;
  }
}
