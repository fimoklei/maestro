import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";

import { caseNames } from "./apm-record.mjs";
import { markRows } from "./capture-apm-fixtures.mjs";

const refreshes = (result) =>
  result.role === "ceiling" && result.verdict === "merge";

const knownName = (knownNames) => (name) => {
  if (!knownNames.includes(name))
    throw new Error(`not a captured fixture: ${name}`);
};

const Refreshed = z.array(z.string());
const Captures = z.record(z.string(), z.string());

export function fixturesToCommit(result, knownNames) {
  if (!refreshes(result)) return [];
  const refreshed = Refreshed.safeParse(result.refreshed);
  if (!refreshed.success)
    throw new Error("gate result names no refreshed fixtures");
  refreshed.data.forEach(knownName(knownNames));
  return refreshed.data;
}

export function marksToWrite(result, knownNames) {
  if (!refreshes(result)) return new Map();
  const captures = Captures.safeParse(result.captures);
  if (!captures.success) throw new Error("gate result names no captures");
  const marks = new Map(Object.entries(captures.data));
  [...marks.keys()].forEach(knownName(knownNames));
  return marks;
}

function main() {
  const [resultPath, capturesDir, targetRoot] = process.argv.slice(2);
  if (!resultPath || !capturesDir || !targetRoot) {
    console.error(
      "usage: apm-refresh.mjs <verdict.json> <captures-dir> <target-repo-root>",
    );
    process.exit(2);
  }
  const fixtures = join(resolve(targetRoot), "tests/fixtures");
  const result = JSON.parse(readFileSync(resultPath, "utf8"));
  const names = fixturesToCommit(result, caseNames);
  const marks = marksToWrite(result, caseNames);
  for (const name of names) {
    copyFileSync(join(capturesDir, name), join(fixtures, name));
    console.log(`refreshed: ${name}`);
  }
  if (names.length === 0) console.log("no fixture to refresh");
  if (marks.size > 0) {
    const readme = join(fixtures, "README.md");
    writeFileSync(readme, markRows(readFileSync(readme, "utf8"), marks));
    console.log("README marks written");
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
