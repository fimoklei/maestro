import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sourceFiles } from "./lib/source-files.mjs";

export const BASELINE = "scripts/copy-catalogue-baseline.json";

const FIELD = /^\s*-\s+(?:(?:Heading|Body|Detail|Items):\s*)?/;
const SENTENCE_END = /[.?!]$/;
const TEST_FILE = /\.test\.tsx?$/;

function sentencesOf(text) {
  return text
    .replace(FIELD, "")
    .split(/(?<=[.?!])\s+/)
    .map((piece) => piece.trim())
    .filter((piece) => SENTENCE_END.test(piece) && piece.includes(" "));
}

function catalogueSentences(root) {
  const owners = new Map();
  const catalogues = sourceFiles(root, {
    under: ["packages"],
    match: (file) => file.endsWith(".copy.md"),
  });
  for (const { file, text } of catalogues) {
    const sibling = file.replace(/\.copy\.md$/, ".test.ts");
    for (const line of text.split("\n")) {
      if (line.startsWith("#")) continue;
      for (const sentence of sentencesOf(line)) {
        const tests = owners.get(sentence) ?? new Set();
        tests.add(sibling);
        owners.set(sentence, tests);
      }
    }
  }
  return owners;
}

const ENDING_LENGTH = 8;

function sentencesByEnding(sentences) {
  const byEnding = new Map();
  for (const sentence of sentences) {
    const ending = sentence.slice(-ENDING_LENGTH);
    byEnding.set(ending, [...(byEnding.get(ending) ?? []), sentence]);
  }
  return byEnding;
}

function sentencesIn(source, byEnding) {
  const found = new Set();
  for (const { index } of source.matchAll(/[.?!]/g)) {
    const end = index + 1;
    for (let length = 1; length <= ENDING_LENGTH; length += 1) {
      const ending = source.slice(Math.max(0, end - length), end);
      for (const sentence of byEnding.get(ending) ?? []) {
        if (source.endsWith(sentence, end)) found.add(sentence);
      }
    }
  }
  return found;
}

function occurrences(line, sentence) {
  const found = [];
  for (
    let at = line.indexOf(sentence);
    at !== -1;
    at = line.indexOf(sentence, at + 1)
  ) {
    if (at === 0 || !/\w/.test(line[at - 1])) found.push(at);
  }
  return found;
}

export function retypedSentences(root) {
  const owners = catalogueSentences(root);
  const byEnding = sentencesByEnding(owners.keys());
  const tests = sourceFiles(root, {
    under: ["packages", "tests"],
    match: (file) => TEST_FILE.test(file),
  });
  return tests.flatMap(({ file, text: source }) => {
    const spelled = sentencesIn(source, byEnding);
    const retyped = [...owners.keys()].filter(
      (sentence) => spelled.has(sentence) && !owners.get(sentence).has(file),
    );
    return source.split("\n").flatMap((text, index) =>
      retyped
        .flatMap((sentence) =>
          occurrences(text, sentence).map((at) => ({ at, sentence })),
        )
        .sort((a, b) => a.at - b.at)
        .map(({ sentence }) => ({ file, line: index + 1, sentence })),
    );
  });
}

function countCopies(copies) {
  const counts = {};
  for (const { file } of copies) counts[file] = (counts[file] ?? 0) + 1;
  return counts;
}

function readBaseline(root) {
  try {
    return JSON.parse(readFileSync(join(root, BASELINE), "utf8"));
  } catch {
    return {};
  }
}

export function checkRatchet(root) {
  const copies = retypedSentences(root);
  const counts = countCopies(copies);
  const baseline = readBaseline(root);
  const files = [
    ...new Set([...Object.keys(counts), ...Object.keys(baseline)]),
  ];
  return files.sort().flatMap((file) => {
    const count = counts[file] ?? 0;
    const allowed = baseline[file] ?? 0;
    if (count === allowed) return [];
    const summary = `${file}: ${count} catalogue sentences, baseline ${allowed}`;
    if (count < allowed) return [`${summary} (stale)`];
    return [
      summary,
      ...copies
        .filter((copy) => copy.file === file)
        .map(({ line, sentence }) => `${file}:${line}: ${sentence}`),
    ];
  });
}

function writeBaseline(root) {
  const counts = countCopies(retypedSentences(root));
  const sorted = Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(join(root, BASELINE), `${JSON.stringify(sorted, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = resolve(
    args.find((arg) => !arg.startsWith("--")) ??
      join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  const update = args.includes("--update");
  const offenders = checkRatchet(root);
  const stale = offenders.filter((line) => line.endsWith("(stale)"));
  const grown = offenders.filter((line) => !line.endsWith("(stale)"));
  for (const offender of update ? grown : offenders) console.log(offender);

  if (grown.length > 0) {
    console.error(
      "copy-catalogue-ratchet: a test spells out a sentence from another module's copy catalogue. Take the sentence from the copy function instead.",
    );
    process.exitCode = 1;
  } else if (update) {
    writeBaseline(root);
  } else if (stale.length > 0) {
    console.error(
      `copy-catalogue-ratchet: ${stale.length} files have fewer catalogue sentences than the baseline. Run \`pnpm copy-catalogue-ratchet --update\` to lock the drop in.`,
    );
    process.exitCode = 1;
  }
}
