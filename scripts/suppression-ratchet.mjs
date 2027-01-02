import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { commentsByLine } from "./lib/comments.mjs";
import {
  compareCounts,
  readBaseline,
  runRatchet,
  writeBaseline,
} from "./lib/count-ratchet.mjs";
import { sourceFiles } from "./lib/source-files.mjs";

export const BASELINE = "scripts/suppression-baseline.json";

const SUPPRESSION =
  /^\s*(?:\/\/\/?|\/\*\*?)\s*(?:biome-ignore|@ts-expect-error|@ts-ignore|@ts-nocheck)/;
const MAY_SUPPRESS = /biome-ignore|@ts-/;

export function countSuppressions(root) {
  const counts = {};
  const files = sourceFiles(root, {
    under: ["packages", "tests", "scripts"],
    match: (file) => /\.(tsx?|mts|mjs|js)$/.test(file),
  });
  for (const { file, text } of files) {
    if (!MAY_SUPPRESS.test(text)) continue;
    const count = [...commentsByLine(file, text).values()].filter((comment) =>
      SUPPRESSION.test(comment),
    ).length;
    if (count > 0) counts[file] = count;
  }
  return counts;
}

export function checkRatchet(root) {
  return compareCounts({
    counts: countSuppressions(root),
    baseline: readBaseline(root, BASELINE),
    allowedByDefault: 0,
    summary: (file, count, allowed) =>
      `${file}: ${count} suppressed checks, baseline ${allowed}`,
    details: () => [],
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
    name: "suppression-ratchet",
    grownMessage:
      "a file gained a biome-ignore or @ts- directive. Fix the cause. Only the operator raises the baseline.",
    check: () => checkRatchet(root),
    update: () => writeBaseline(root, BASELINE, countSuppressions(root)),
  });
}
