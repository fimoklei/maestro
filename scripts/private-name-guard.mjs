import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { repoFiles } from "./lib/repo-files.mjs";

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
const SKIPPED_PATHS = new Set([".claude/worktrees"]);
const ALLOWED_FILES = new Set([
  "scripts/private-name-guard.mjs",
  "tests/fixtures/apm.lock.global-two-tool.yaml",
]);

const skipped = (name) =>
  name.split("/").some((part) => SKIPPED_DIRS.has(part)) ||
  [...SKIPPED_PATHS].some((path) => name.startsWith(`${path}/`));

function textOf(path) {
  const content = readFileSync(path);
  return content.includes(0) ? null : content.toString("utf8");
}

export function findOffenders(root) {
  const offenders = [];
  for (const name of repoFiles(root)) {
    if (skipped(name) || ALLOWED_FILES.has(name)) continue;
    const text = textOf(join(root, name));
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
