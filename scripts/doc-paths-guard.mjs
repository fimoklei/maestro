import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOTS =
  /^(?:packages|scripts|tests|docs|\.claude|\.github|biome-plugins)\//;
const NOT_A_PATH = /[\s*<>{}…~$]/;
const ON_DEMAND = /^\.claude\/worktrees(?:\/|$)/;
const CODE_SPAN = /`([^`\n]+)`/g;
const HEADING_POINTER = /`([^`\s]+\.md)`\s+[→§]\s+"?([A-Z][^().,;:"|]*)/g;
const HEADING_OR_FIRST_CELL = /^(?:#+ +(.+)|\| *([^|]+?) *\|.*)$/gm;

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

function existsInThisCase(path) {
  return (
    existsSync(path) && readdirSync(dirname(path)).includes(basename(path))
  );
}

function pointedFile(root, name) {
  return [name, `.claude/rules/${name}`]
    .map((path) => join(root, path))
    .find(existsInThisCase);
}

function startsWithWords(text, words) {
  return text === words || text.startsWith(`${words} `);
}

function holdsHeading(text, pointed) {
  return [...text.matchAll(HEADING_OR_FIRST_CELL)]
    .map(([, heading, cell]) => (heading ?? cell).trim())
    .some(
      (anchor) =>
        startsWithWords(anchor, pointed) || startsWithWords(pointed, anchor),
    );
}

function missingHeadings(root, doc, text) {
  return [...text.matchAll(HEADING_POINTER)].flatMap((match) => {
    const [, name, words] = match;
    const file = pointedFile(root, name);
    const pointed = words.replace(/\s+/g, " ").trim();
    if (!file || holdsHeading(readFileSync(file, "utf8"), pointed)) {
      return [];
    }
    const line = text.slice(0, match.index).split("\n").length;
    return [`${doc}:${line}: ${name} has no heading or table row ${pointed}`];
  });
}

export function findMissingPaths(root) {
  const missing = [];
  for (const doc of agentDocs(root)) {
    const text = readFileSync(join(root, doc), "utf8");
    text.split("\n").forEach((line, index) => {
      for (const [, span] of line.matchAll(CODE_SPAN)) {
        const path = repoPathIn(span);
        if (path !== null && !existsSync(join(root, path))) {
          missing.push(`${doc}:${index + 1}: ${path} does not exist`);
        }
      }
    });
    missing.push(...missingHeadings(root, doc, text));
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
