import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOTS =
  /^(?:packages|scripts|tests|docs|\.claude|\.github|biome-plugins)\//;
const NOT_A_PATH = /[\s*<>{}…~$]/;
const ON_DEMAND = /^\.claude\/worktrees(?:\/|$)/;
const CODE_SPAN = /`([^`\n]+)`/g;

function listed(root, dir, pick) {
  try {
    return readdirSync(join(root, dir), { withFileTypes: true })
      .filter(pick)
      .map((entry) => `${dir}/${entry.name}`);
  } catch {
    return [];
  }
}

function agentDocs(root) {
  const top = ["AGENTS.md", "CODING_STANDARDS.md", "LEARNINGS.md"].filter(
    (name) => existsSync(join(root, name)),
  );
  const markdown = (entry) => entry.isFile() && entry.name.endsWith(".md");
  const skills = listed(root, ".claude/skills", (entry) => entry.isDirectory())
    .map((dir) => `${dir}/SKILL.md`)
    .filter((path) => existsSync(join(root, path)));
  return [
    ...top,
    ...listed(root, ".claude/rules", markdown),
    ...listed(root, ".claude/agents", markdown),
    ...listed(root, "docs/agents", markdown),
    ...skills,
  ];
}

function repoPathIn(span) {
  const path = span.replace(/:\d+(?:-\d+)?$/, "").replace(/\/$/, "");
  if (!REPO_ROOTS.test(path) || NOT_A_PATH.test(path) || ON_DEMAND.test(path)) {
    return null;
  }
  return path;
}

export function findMissingPaths(root) {
  const missing = [];
  for (const doc of agentDocs(root)) {
    const lines = readFileSync(join(root, doc), "utf8").split("\n");
    lines.forEach((line, index) => {
      for (const [, span] of line.matchAll(CODE_SPAN)) {
        const path = repoPathIn(span);
        if (path !== null && !existsSync(join(root, path))) {
          missing.push(`${doc}:${index + 1}: ${path} does not exist`);
        }
      }
    });
  }
  return missing;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  const missing = findMissingPaths(root);
  if (missing.length > 0) {
    console.log(missing.join("\n"));
    process.exitCode = 1;
  }
}
