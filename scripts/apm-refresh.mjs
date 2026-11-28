import { copyFileSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { caseNames } from "./capture-apm-fixtures.mjs";

export function fixturesToCommit(result, knownNames) {
  if (result.role !== "ceiling" || result.verdict !== "merge") return [];
  if (!Array.isArray(result.refreshed))
    throw new Error("gate result names no refreshed fixtures");
  for (const name of result.refreshed) {
    if (!knownNames.includes(name))
      throw new Error(`not a captured fixture: ${name}`);
  }
  return result.refreshed;
}

function main() {
  const [resultPath, capturesDir] = process.argv.slice(2);
  if (!resultPath || !capturesDir) {
    console.error("usage: apm-refresh.mjs <verdict.json> <captures-dir>");
    process.exit(2);
  }
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const names = fixturesToCommit(
    JSON.parse(readFileSync(resultPath, "utf8")),
    caseNames,
  );
  for (const name of names) {
    copyFileSync(
      join(capturesDir, name),
      join(repoRoot, "tests/fixtures", name),
    );
    console.log(`refreshed: ${name}`);
  }
  if (names.length === 0) console.log("no fixture to refresh");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
