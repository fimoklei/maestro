// `pnpm comment-guard [root]`: prints `file:line: match` for every comment that
// points at a workshop document, every line citing an ADR or story ID, and every
// line naming the operator's home.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { commentsByLine } from "./lib/comments.mjs";
import { sourceFiles } from "./lib/source-files.mjs";

// Matched anywhere in a line; bracketed so the guard passes its own source.
const ADR_POINTERS = [/ADR[-]/, /ADR[ ]00/];
const STORY_ID = /\(J\d+\)/;
const DOCUMENT_POINTERS = [
  /docs\/research/,
  /LEARNINGS/,
  /apm-behavior/,
  /\.claude\//,
  /docs\/jobs\.md/,
  /design-principles/,
];
const HOME = /\/Users\/michielmerks/;
const MARKUP = /^packages\/.*\.(css|html)$/;
const CODE = /\.(tsx?|mts|mjs|js)$/;

function firstMatch(patterns, line) {
  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) return match[0];
  }
  return null;
}

export function findOffenders(root) {
  const offenders = [];
  const report = (file, line, match) =>
    offenders.push(`${file}:${line}: ${match}`);

  const scanned = sourceFiles(root, {
    under: ["packages", "tests", "scripts"],
    match: (file) => MARKUP.test(file) || CODE.test(file),
  });
  for (const { file, text } of scanned) {
    const markup = MARKUP.test(file);
    const comments =
      !markup && firstMatch(DOCUMENT_POINTERS, text)
        ? commentsByLine(file, text)
        : new Map();
    text.split("\n").forEach((line, i) => {
      const match =
        firstMatch([HOME, ...ADR_POINTERS, STORY_ID], line) ??
        firstMatch(
          DOCUMENT_POINTERS,
          markup ? line : (comments.get(i + 1) ?? ""),
        );
      if (match) report(file, i + 1, match);
    });
  }

  const decisions = sourceFiles(root, {
    under: ["docs/adr"],
    match: () => true,
  });
  for (const { file, text } of decisions) {
    text.split("\n").forEach((line, i) => {
      const match = firstMatch([HOME, STORY_ID, ...DOCUMENT_POINTERS], line);
      if (match) report(file, i + 1, match);
    });
  }

  return offenders;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  const offenders = findOffenders(root);
  for (const offender of offenders) console.log(offender);
  if (offenders.length > 0) {
    console.error(
      `comment-guard: ${offenders.length} offending lines. Code and ADRs may not name a story ID or the operator's home, and code may not cite an ADR; a code comment and any ADR line may not name a workshop document (docs/research, LEARNINGS, apm-behavior, .claude/, docs/jobs.md, design-principles).`,
    );
    process.exitCode = 1;
  }
}
