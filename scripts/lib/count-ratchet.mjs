import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function readBaseline(root, baselinePath) {
  try {
    return JSON.parse(readFileSync(join(root, baselinePath), "utf8"));
  } catch {
    return {};
  }
}

export function writeBaseline(root, baselinePath, counts) {
  const sorted = Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(
    join(root, baselinePath),
    `${JSON.stringify(sorted, null, 2)}\n`,
  );
}

export function compareCounts({
  counts,
  baseline,
  allowedByDefault,
  summary,
  details,
}) {
  const keys = [...new Set([...Object.keys(counts), ...Object.keys(baseline)])];
  return keys.sort().flatMap((key) => {
    const count = counts[key] ?? 0;
    const allowed = baseline[key] ?? allowedByDefault;
    if (count === allowed || (count < allowed && baseline[key] === undefined)) {
      return [];
    }
    const line = summary(key, count, allowed);
    if (count < allowed) return [`${line} (stale)`];
    return [line, ...details(key)];
  });
}

export function runRatchet({ argv, check, update, name, grownMessage }) {
  const updating = argv.includes("--update");
  const offenders = check();
  const stale = offenders.filter((line) => line.endsWith("(stale)"));
  const grown = offenders.filter(
    (line) => !line.endsWith("(stale)") && !line.startsWith("  "),
  );
  for (const offender of updating
    ? offenders.filter((line) => !line.endsWith("(stale)"))
    : offenders) {
    console.log(offender);
  }
  if (grown.length > 0) {
    console.error(`${name}: ${grownMessage}`);
    process.exitCode = 1;
  } else if (updating) {
    update();
  } else if (stale.length > 0) {
    console.error(
      `${name}: ${stale.length} entries are below the baseline. Run \`pnpm ${name} --update\` to lock the drop in.`,
    );
    process.exitCode = 1;
  }
}
