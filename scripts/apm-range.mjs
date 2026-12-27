import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const KEYS = ["floor", "ceiling"];

export function parseApmRange(text) {
  let range;
  try {
    range = JSON.parse(text);
  } catch {
    throw new Error("apm-range.json is not JSON");
  }
  for (const key of KEYS) {
    if (typeof range?.[key] !== "string" || !/^\d+\.\d+\.\d+$/.test(range[key]))
      throw new Error(`apm-range.json: "${key}" is not a version number`);
  }
  return { floor: range.floor, ceiling: range.ceiling };
}

export const readApmRange = (repoRoot) =>
  parseApmRange(readFileSync(join(repoRoot, "apm-range.json"), "utf8"));

const README_RANGE = /\bAPM \d+\.\d+\.\d+ to \d+\.\d+\.\d+\./g;

export function withReadmeRange(readme, { floor, ceiling }) {
  if (readme.match(README_RANGE)?.length !== 1)
    throw new Error("README.md must name the apm range once");
  return readme.replace(README_RANGE, `APM ${floor} to ${ceiling}.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [repoRoot, key] = process.argv.slice(2);
  if (!repoRoot || !KEYS.includes(key)) {
    console.error("usage: apm-range.mjs <repo-root> floor|ceiling");
    process.exit(2);
  }
  console.log(readApmRange(repoRoot)[key]);
}
