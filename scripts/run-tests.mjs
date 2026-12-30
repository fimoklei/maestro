#!/usr/bin/env node
// Runs vitest and keeps the complete output on disk in `.logs/`.

import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync } from "node:fs";
import { dirname, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { changedFiles } from "./lib/changed-files.mjs";
import { idleWatch } from "./lib/idle-watch.mjs";
import { nodeVersionNotice } from "./lib/node-version-notice.mjs";
import { sourceScanTests } from "./lib/source-scan-tests.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const logPath = resolve(repoRoot, ".logs/test.log");
const argv = process.argv.slice(2);
const filesAt = argv.indexOf("--");
const flags = filesAt === -1 ? argv : argv.slice(0, filesAt);

const given = filesAt === -1 ? null : argv.slice(filesAt + 1);
const affected = flags.includes("--affected");
const sinceAt = flags.indexOf("--since");
const since = sinceAt === -1 ? null : flags[sinceAt + 1];
if (since === undefined || (since !== null && !affected)) {
  process.stderr.write("--since takes a ref and needs --affected\n");
  process.exit(2);
}
const rest = flags.filter(
  (flag, index) =>
    flag !== "--affected" &&
    (sinceAt === -1 || index < sinceAt || index > sinceAt + 1),
);

let changed = [];
if (affected && given !== null) {
  changed = given;
  if (changed.length === 0) process.exit(0);
} else if (affected) {
  try {
    changed = changedFiles(repoRoot, since);
  } catch {
    process.stderr.write(`git could not compare against ${since}\n`);
    process.exit(2);
  }
  if (changed.length === 0) {
    process.stdout.write(
      since === null
        ? "No uncommitted changes, so no tests ran. For committed or merged work: pnpm test:affected --since origin/main\n"
        : `No changes since ${since}, so no tests ran.\n`,
    );
    process.exit(0);
  }
}
const loopLaneTests = () =>
  execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "packages/*/src/*.test.ts",
      "packages/*/src/*.test.tsx",
      "tests/unit/*.test.ts",
      "tests/integration/*.test.ts",
    ],
    { cwd: repoRoot },
  )
    .toString()
    .split("\0")
    .filter(Boolean)
    .map((path) => ({
      path,
      text: readFileSync(resolve(repoRoot, path), "utf8"),
    }));

const DOCUMENTATION = /^(?!packages\/|tests\/|scripts\/).*\.(?:md|png|svg)$/;
const WORKSPACE_MANIFEST = /^(?:packages\/[^/]+\/)?package\.json$/;
const manifests = changed.filter((path) => WORKSPACE_MANIFEST.test(path));
const related = changed.filter((path) => !manifests.includes(path));
const scans = affected ? sourceScanTests(changed, loopLaneTests()) : [];
const selected = new Set([...related, ...scans]);
if (manifests.length > 0) {
  process.stdout.write(
    `CI runs the full suite for ${manifests.join(", ")}; this run leaves it out.\n`,
  );
}
if (affected && selected.size === 0) process.exit(0);
if (affected && [...selected].every((path) => DOCUMENTATION.test(path))) {
  process.stdout.write(
    "Only documentation changed, and no test names its path, so no tests ran.\n",
  );
  process.exit(0);
}

const rootGlob = repoRoot.replaceAll("\\", "/");
const RELATED = ["related", "--run", "--passWithNoTests"];
const writesReport = rest.some((flag) => flag.startsWith("--outputFile"));
const scansFirst = scans.length > 0 && !writesReport;
const relatedAfterScans = related.every((path) => DOCUMENTATION.test(path))
  ? []
  : [
      [
        ...RELATED,
        ...rest,
        ...scans.flatMap((path) => ["--exclude", posix.join(rootGlob, path)]),
        ...related,
      ],
    ];
const vitestRuns = !affected
  ? [["run", ...rest]]
  : scansFirst
    ? [["run", ...rest, ...scans], ...relatedAfterScans]
    : [[...RELATED, ...rest, ...selected]];

mkdirSync(dirname(logPath), { recursive: true });
const log = createWriteStream(logPath, { flags: "w" });

for (const args of vitestRuns) {
  log.write(`command: pnpm exec vitest ${args.join(" ")}\n`);
}
log.write(`started: ${new Date().toISOString()}\n`);
log.write("---\n");

const versionNotice = nodeVersionNotice(repoRoot);
if (versionNotice !== null) {
  const line = `[run-tests] ${versionNotice}\n`;
  process.stderr.write(line);
  log.write(line);
}

const vitest = resolve(repoRoot, "node_modules/vitest/vitest.mjs");
const STALL_MS = 180_000;

// Colour stays on screen; the file gets plain text so it greps cleanly.
const runVitest = (args) =>
  new Promise((done) => {
    const child = spawn(process.execPath, [vitest, ...args], {
      cwd: repoRoot,
      env: { ...process.env, FORCE_COLOR: "1" },
      stdio: ["inherit", "pipe", "pipe"],
    });

    const watch = idleWatch({ limitMs: STALL_MS, startedAt: Date.now() });
    const stallTimer = setInterval(() => {
      const idle = watch.check(Date.now());
      if (idle === null) return;
      const notice = `\n[run-tests] no output for ${Math.round(idle / 60_000)} min. Check for workers: pgrep -P ${child.pid}\n`;
      process.stderr.write(notice);
      log.write(notice);
    }, 30_000);

    const tee = (source, sink) => {
      source.on("data", (chunk) => {
        watch.output(Date.now());
        sink.write(chunk);
        log.write(stripVTControlCharacters(chunk.toString()));
      });
    };

    tee(child.stdout, process.stdout);
    tee(child.stderr, process.stderr);

    child.on("error", (error) => {
      clearInterval(stallTimer);
      const notice = `failed to start vitest: ${error.message}\n`;
      process.stderr.write(notice);
      log.write(notice);
      done({ exitCode: 1, signal: null });
    });

    child.on("close", (code, signal) => {
      clearInterval(stallTimer);
      done({ exitCode: code ?? 1, signal });
    });
  });

let result = { exitCode: 0, signal: null };
for (const args of vitestRuns) {
  result = await runVitest(args);
  if (result.exitCode !== 0) break;
}
log.end(
  `---\nfinished: ${new Date().toISOString()}\nexit code: ${result.exitCode}${result.signal ? ` (signal ${result.signal})` : ""}\n`,
  () => process.exit(result.exitCode),
);
