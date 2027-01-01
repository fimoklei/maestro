import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { repoFiles } from "./lib/repo-files.mjs";

const REPO_ROOTS =
  /^(?:packages|scripts|tests|docs|\.claude|\.github|biome-plugins)\//;
const NOT_A_PATH = /[\s*<>{}…~$]/;
const ON_DEMAND = /^\.claude\/worktrees(?:\/|$)/;
const CODE_MAP = "docs/agents/codebase-map.md";
const SHORT_FILE_NAME =
  /^(?:[\w-]+\/)*\w[\w.-]*\.(?:[cm]?[jt]sx?|css|json|md|ya?ml|sh|py|grit)$/;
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

const withoutLineSuffix = (span) => span.replace(/:\d+(?:-\d+)?$/, "");

function repoPathIn(span) {
  const path = withoutLineSuffix(span).replace(/\/$/, "");
  if (!REPO_ROOTS.test(path) || NOT_A_PATH.test(path) || ON_DEMAND.test(path)) {
    return null;
  }
  return path;
}

function shortFileNameIn(span) {
  const name = withoutLineSuffix(span);
  return !REPO_ROOTS.test(name) && SHORT_FILE_NAME.test(name) ? name : null;
}

function shortNameLookup(root) {
  let files;
  return (name) => {
    files ??= repoFiles(root);
    return files.some((file) => file === name || file.endsWith(`/${name}`));
  };
}

export function findMissingPaths(root) {
  const missing = [];
  const matchesRepoFile = shortNameLookup(root);
  for (const doc of agentDocs(root)) {
    const lines = readFileSync(join(root, doc), "utf8").split("\n");
    lines.forEach((line, index) => {
      for (const [, span] of line.matchAll(CODE_SPAN)) {
        const path = repoPathIn(span);
        if (path !== null && !existsSync(join(root, path))) {
          missing.push(`${doc}:${index + 1}: ${path} does not exist`);
        }
        const name = doc === CODE_MAP ? shortFileNameIn(span) : null;
        if (name !== null && !matchesRepoFile(name)) {
          missing.push(
            `${doc}:${index + 1}: ${name} matches no file in the repo`,
          );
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
