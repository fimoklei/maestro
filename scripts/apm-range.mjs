import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";

const KEYS = ["floor", "ceiling"];

const Version = z.string().regex(/^\d+\.\d+\.\d+$/);
const ApmRange = z.object({ floor: Version, ceiling: Version });

export function parseApmRange(text) {
  let range;
  try {
    range = JSON.parse(text);
  } catch {
    throw new Error("apm-range.json is not JSON");
  }
  const parsed = ApmRange.safeParse(range);
  if (!parsed.success) {
    const key = parsed.error.issues[0]?.path[0] ?? KEYS[0];
    throw new Error(`apm-range.json: "${String(key)}" is not a version number`);
  }
  return parsed.data;
}

export const readApmRange = (repoRoot) =>
  parseApmRange(readFileSync(join(repoRoot, "apm-range.json"), "utf8"));

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [repoRoot, key] = process.argv.slice(2);
  if (!repoRoot || !KEYS.includes(key)) {
    console.error("usage: apm-range.mjs <repo-root> floor|ceiling");
    process.exit(2);
  }
  console.log(readApmRange(repoRoot)[key]);
}
