import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const APM_PATHS = [
  "apm-range.json",
  "docs/apm-behavior.md",
  "packages/core/src/deploy/",
  "packages/core/src/deploy-state/",
  "packages/core/src/lockfile/",
  "packages/core/src/inventory/",
  "packages/core/src/drift/",
  "tests/fixtures/apm",
  "tests/integration/apm-",
  "scripts/apm-gate.mjs",
  "scripts/apm-lane.mjs",
  "scripts/apm-refresh.mjs",
  "scripts/capture-apm-fixtures.mjs",
  "scripts/run-apm-canary.sh",
];

export function touchesApm(paths) {
  return paths.some((path) =>
    APM_PATHS.some((apmPath) => path.startsWith(apmPath)),
  );
}

export function apmLegs({ floor, ceiling }) {
  if (floor === ceiling)
    return [
      { name: `floor and ceiling ${floor}`, version: floor, role: "ceiling" },
    ];
  return [
    { name: `floor ${floor}`, version: floor, role: "floor" },
    { name: `ceiling ${ceiling}`, version: ceiling, role: "ceiling" },
  ];
}

function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const changed = execFileSync(
    "git",
    ["diff", "--name-only", "-z", "HEAD^1", "HEAD"],
    { cwd: repoRoot, encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean);
  const range = JSON.parse(
    readFileSync(join(repoRoot, "apm-range.json"), "utf8"),
  );
  console.log(`run=${touchesApm(changed)}`);
  console.log(`legs=${JSON.stringify(apmLegs(range))}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
