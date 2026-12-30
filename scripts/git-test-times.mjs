import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";

import { gh, ghJson } from "./lib/github.mjs";

const TIMES = new URL("../tests/git/file-times.json", import.meta.url);
const GIT_TESTS = new URL("../tests/git/", import.meta.url);
const ESCAPE = "\u001b";
const JOB = /^test-windows-git \(/;
const PASSED_FILE = /✓\s+\|?git\|?\s+(\S+\.test\.ts)\s.*?\s(\d+)\s*ms\s*$/;

export function secondsInLog(log) {
  const seconds = {};
  for (const line of log.split("\n")) {
    if (!JOB.test(line)) continue;
    const [, name, milliseconds] =
      stripVTControlCharacters(line.replaceAll("^[", ESCAPE))
        .trimEnd()
        .match(PASSED_FILE) ?? [];
    if (name !== undefined)
      seconds[name] = Math.max(
        0.1,
        Math.round(Number(milliseconds) / 100) / 10,
      );
  }
  return seconds;
}

export function updatedTimes({ recorded, measured, files }) {
  return Object.fromEntries(
    [...files]
      .sort()
      .map((name) => [name, measured[name] ?? recorded[name]])
      .filter(([, seconds]) => seconds !== undefined),
  );
}

function latestRun() {
  const [run] = ghJson([
    "run",
    "list",
    "--workflow=ci.yml",
    "--status=success",
    "--limit=1",
    "--json=databaseId",
  ]);
  if (run === undefined) throw new Error("no CI run passed yet");
  return String(run.databaseId);
}

function main([given]) {
  const run = given ?? latestRun();
  if (!/^\d+$/.test(run))
    throw new Error("give the number of a CI run: pnpm git-test-times <run>");
  const measured = secondsInLog(gh(["run", "view", run, "--log"]));
  if (Object.keys(measured).length === 0)
    throw new Error(
      `CI run ${run} ran no git tests on Windows: name another run`,
    );
  const recorded = JSON.parse(readFileSync(TIMES, "utf8"));
  const files = readdirSync(GIT_TESTS).filter((name) =>
    name.endsWith(".test.ts"),
  );
  const times = updatedTimes({ recorded, measured, files });
  writeFileSync(TIMES, `${JSON.stringify(times, null, 2)}\n`);
  console.log(
    `Wrote ${Object.keys(measured).length} measured times from CI run ${run}.`,
  );
  const unmeasured = files.filter((name) => !(name in measured));
  if (unmeasured.length > 0)
    console.log(`Not in that run: ${unmeasured.join(", ")}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`[git-test-times] ${error.message}`);
    process.exitCode = 1;
  }
}
