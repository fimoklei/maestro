// Re-runs each single-command apm fixture against the installed apm, every
// case in its own sandbox HOME, and compares it with the committed file.
// Writes to .logs/apm-captures/; --write also copies changed captures and marks.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { apmVersion, caseNames, recordCases } from "./apm-record.mjs";
import {
  FULL_RUN_QUOTA,
  isThrottled,
  obtainRecording,
} from "./apm-recording.mjs";

const withoutReceiptNames = (text) =>
  text.replace(/\b[0-9a-f]{64}\.json\b/g, "<receipt>.json");

// A fixture with no reader may open with `#` notes and the `$` command line;
// apm's own timings change on every run.
const comparable = (text) => {
  const lines = withoutReceiptNames(text)
    .replace(/ (in|after) \d+(\.\d+)?s\b/g, " $1 <t>s")
    .split("\n")
    .map((line) => line.trimEnd());
  const start = lines.findIndex((line) => !/^(# |\$ )/.test(line));
  return start === -1 ? "" : lines.slice(start).join("\n").trimEnd();
};

export const sameOutput = (a, b) => comparable(a) === comparable(b);

const MARKS = { same: " ✓=", differs: "", "exit-mismatch": "", new: " ✚" };

export function markRows(readme, verdicts) {
  return readme.replace(/^\| `([^`]+)`(?: ✓=| ✚)? \|/gm, (row, name) =>
    verdicts.has(name) && verdicts.get(name) in MARKS
      ? `| \`${name}\`${MARKS[verdicts.get(name)]} |`
      : row,
  );
}

const EXIT_ROW = /^(\| `([^`]+)`(?: ✓=| ✚)? \|(?:[^|\n]*\|){2} )(\d+)( \|)/gm;

export const recordedExits = (readme) =>
  new Map(
    [...readme.matchAll(EXIT_ROW)].map(([, , name, exit]) => [
      name,
      Number(exit),
    ]),
  );

export const withExits = (readme, exits) =>
  readme.replace(EXIT_ROW, (row, head, name, _exit, tail) =>
    exits.has(name) ? `${head}${exits.get(name)}${tail}` : row,
  );

export function exitChanges(before, after) {
  const was = recordedExits(before);
  return [...recordedExits(after)]
    .filter(([name, to]) => was.has(name) && was.get(name) !== to)
    .map(([name, to]) => ({ name, from: was.get(name), to }));
}

/** How one capture relates to its committed fixture. */
export function verdict({ text, exit, expectedExit, committed }) {
  if (committed === null) return "new";
  if (isThrottled(text)) return "throttled";
  if (exit !== expectedExit) return "exit-mismatch";
  return sameOutput(text, committed) ? "same" : "differs";
}

export function judge(recording, { committed, exits }) {
  return recording.map(({ name, text, exit, error }) =>
    error === undefined
      ? {
          name,
          result: verdict({
            text,
            exit,
            expectedExit: exits.get(name),
            committed: committed(name),
          }),
          exit,
        }
      : { name, result: `error: ${error}`, exit: null },
  );
}

const committedFixtures = (repoRoot) => (name) => {
  const fixture = join(repoRoot, "tests/fixtures", name);
  return existsSync(fixture) ? readFileSync(fixture, "utf8") : null;
};

const freshCaptures = (repoRoot, recording) => {
  const outDir = join(repoRoot, ".logs/apm-captures");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  for (const { name, text } of recording)
    if (text !== undefined) writeFileSync(join(outDir, name), text);
  return outDir;
};

export async function captureAll(repoRoot, names, recordingFile) {
  const version = apmVersion();
  console.log(version);
  const obtained = await obtainRecording({
    version,
    file: recordingFile,
    repoRoot,
    record: () => recordCases(names),
  });
  if (obtained.status === "quota-short") return obtained;
  const { recording } = obtained;
  const outDir = freshCaptures(repoRoot, recording);
  const judged = judge(recording, {
    committed: committedFixtures(repoRoot),
    exits: recordedExits(
      readFileSync(join(repoRoot, "tests/fixtures/README.md"), "utf8"),
    ),
  });
  for (const { name, result } of judged)
    console.log(`${result.padEnd(14)} ${name}`);
  return {
    status: "captured",
    verdicts: new Map(judged.map(({ name, result }) => [name, result])),
    exits: new Map(judged.map(({ name, exit }) => [name, exit])),
    outDir,
  };
}

const REFRESHED = new Set(["differs", "new", "exit-mismatch"]);

export const refreshedExits = (verdicts, exits) =>
  new Map(
    [...verdicts]
      .filter(
        ([name, result]) =>
          result === "exit-mismatch" && Number.isInteger(exits.get(name)),
      )
      .map(([name]) => [name, exits.get(name)]),
  );

export function writeChanged(repoRoot, outDir, verdicts) {
  const written = [];
  for (const [name, result] of verdicts) {
    if (REFRESHED.has(result)) {
      copyFileSync(join(outDir, name), join(repoRoot, "tests/fixtures", name));
      written.push(name);
    }
  }
  return written;
}

async function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const onlyAt = process.argv.indexOf("--only");
  const run = await captureAll(
    repoRoot,
    onlyAt === -1 ? caseNames : process.argv.slice(onlyAt + 1),
    null,
  );
  const { quota, verdicts, exits, outDir } = run;
  if (run.status === "quota-short") {
    console.error(
      `anonymous GitHub quota: ${quota.remaining ?? "unknown"} left, need ${FULL_RUN_QUOTA}; resets ${quota.resetAt ?? "unknown"}. Captures taken now would hold the rate-limit line.`,
    );
    process.exit(1);
  }
  if (process.argv.includes("--write")) {
    writeChanged(repoRoot, outDir, verdicts);
    const readme = join(repoRoot, "tests/fixtures/README.md");
    writeFileSync(
      readme,
      withExits(
        markRows(readFileSync(readme, "utf8"), verdicts),
        refreshedExits(verdicts, exits),
      ),
    );
    console.log("fixtures and README marks written");
  }
  console.log(`captures in ${outDir}`);
  const failed = [...verdicts.values()].some(
    (result) => result !== "same" && result !== "differs",
  );
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
