// `pnpm rules-guard [root]`: prints `rule: problem` for every Claude rule file
// whose `paths:` pattern matches no file, and for every unscoped rule. A renamed
// folder otherwise stops a rule loading without any failure.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, matchesGlob, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { repoFiles } from "./lib/repo-files.mjs";
import { pathsOf } from "./lib/rule-paths.mjs";

const SKIPPED_DIRS = new Set([
  "node_modules",
  "dist",
  "coverage",
  "storybook-static",
]);
const SKIPPED_PATHS = new Set([".claude/worktrees"]);

const skipped = (name) =>
  name.split("/").some((part) => SKIPPED_DIRS.has(part)) ||
  [...SKIPPED_PATHS].some((path) => name.startsWith(`${path}/`));

const root = resolve(
  process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".."),
);
const rulesDir = join(root, ".claude", "rules");
let rules;
try {
  rules = readdirSync(rulesDir).filter((name) => name.endsWith(".md"));
} catch {
  rules = [];
}

const files = repoFiles(root).filter((name) => !skipped(name));
const problems = [];
for (const name of rules.sort()) {
  const rule = `.claude/rules/${name}`;
  const patterns = pathsOf(readFileSync(join(rulesDir, name), "utf8"));
  if (patterns === null || patterns.length === 0) {
    problems.push(
      `${rule}: no paths frontmatter, so it loads in every session`,
    );
    continue;
  }
  for (const pattern of patterns) {
    if (!files.some((file) => matchesGlob(file, pattern))) {
      problems.push(`${rule}: ${pattern} matches no file`);
    }
  }
}

if (problems.length > 0) {
  console.log(problems.join("\n"));
  process.exit(1);
}
