import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, matchesGlob, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";

import { caseNames } from "./apm-record.mjs";
import {
  captureAll,
  sameOutput,
  writeChanged,
} from "./capture-apm-fixtures.mjs";

const CAPTURED = new Set(["same", "differs", "new"]);

const changedFromMain = (capture) =>
  CAPTURED.has(capture.result) &&
  (capture.main === null || !sameOutput(capture.text, capture.main));

export const LINE_KINDS = [
  "canary failed",
  "test failed",
  "unread fixture changed",
  "capture exit changed",
  "capture failed",
  "capture throttled",
];

const line = (kind) => (name) => ({ kind, name });

const captureLine = (capture, named) => {
  if (capture.result === "exit-mismatch")
    return line("capture exit changed")(capture.name);
  if (capture.result.startsWith("error"))
    return line("capture failed")(capture.name);
  if (changedFromMain(capture) && !named(capture.name))
    return line("unread fixture changed")(capture.name);
  return null;
};

export function decide({
  captures,
  failedCanaries,
  failedTests,
  testFiles,
  role,
}) {
  const named = (name) => testFiles.some((test) => test.text.includes(name));
  const held = [
    ...failedCanaries.map(line("canary failed")),
    ...failedTests.map(line("test failed")),
    ...(role === "floor"
      ? []
      : captures.map((c) => captureLine(c, named)).filter(Boolean)),
  ];
  const throttled = captures
    .filter((c) => c.result === "throttled")
    .map((c) => line("capture throttled")(c.name));
  const verdict =
    held.length > 0
      ? "decision-needed"
      : throttled.length > 0
        ? "inconclusive"
        : "merge";
  return { verdict, summary: [...held, ...throttled] };
}

const VitestReport = z.object({
  testResults: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
      assertionResults: z.array(
        z.object({ status: z.string(), fullName: z.string() }),
      ),
    }),
  ),
});

export function failuresOf(report, repoRoot, lane) {
  const parsed = VitestReport.safeParse(report);
  if (!parsed.success) throw new Error(`${lane} gave an unexpected report`);
  const failed = [];
  for (const result of parsed.data.testResults) {
    const path = relative(repoRoot, result.name).split(sep).join("/");
    const tests = result.assertionResults.filter((t) => t.status === "failed");
    if (tests.length > 0)
      failed.push(...tests.map((t) => `${path} > ${t.fullName}`));
    else if (result.status === "failed") failed.push(path);
  }
  return failed;
}

const failedIn = (reportPath, repoRoot, lane) =>
  existsSync(reportPath)
    ? failuresOf(JSON.parse(readFileSync(reportPath, "utf8")), repoRoot, lane)
    : [`${lane} gave no report`];

const vitestRun = (repoRoot, command, args, reportPath) => {
  rmSync(reportPath, { force: true });
  return new Promise((done) => {
    const child = spawn(
      command[0],
      [
        ...command.slice(1),
        ...args,
        "--reporter=default",
        "--reporter=json",
        `--outputFile.json=${reportPath}`,
      ],
      { cwd: repoRoot, stdio: "inherit" },
    );
    child.on("error", () => done());
    child.on("close", () => done());
  });
};

const FIXTURES = "tests/fixtures";

const mainFixturesOf = (repoRoot) => {
  const git = (args) =>
    execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
  const onMain = new Set(
    git(["ls-tree", "--name-only", "-z", "origin/main", `${FIXTURES}/`])
      .split("\0")
      .filter(Boolean),
  );
  return (name) => {
    const path = `${FIXTURES}/${name}`;
    return onMain.has(path) ? git(["show", `origin/main:${path}`]) : null;
  };
};

const refuseUsage = () => {
  console.error(
    "usage: apm-gate.mjs --role floor|ceiling [--recording <file>]",
  );
  process.exit(2);
};

const roleOf = (argv) => {
  const role = argv[argv.indexOf("--role") + 1];
  if (!argv.includes("--role") || !["floor", "ceiling"].includes(role)) {
    refuseUsage();
  }
  return role;
};

const recordingOf = (argv) => {
  const at = argv.indexOf("--recording");
  if (at === -1) return null;
  return argv[at + 1] || refuseUsage();
};

const GATE_LANES = {
  core: ["packages/core/src/**/*.test.ts", "tests/unit/**/*.test.ts"],
  integration: ["tests/integration/**/*.test.ts"],
};

const GATE_TOOLING = [
  "apm-gate",
  "apm-lane",
  "apm-refresh",
  "apm-held-bump",
  "apm-range",
  "capture-apm-fixtures",
  "ci-workflow",
].map((name) => `tests/unit/${name}.test.ts`);

export const fixtureReaders = (paths) =>
  paths.filter(
    (path) =>
      !GATE_TOOLING.includes(path) &&
      Object.values(GATE_LANES)
        .flat()
        .some((glob) => matchesGlob(path, glob)),
  );

const testFilesOf = (repoRoot) =>
  fixtureReaders(
    execFileSync("git", ["ls-files", "-z"], {
      cwd: repoRoot,
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean),
  ).map((path) => ({
    path,
    text: readFileSync(join(repoRoot, path), "utf8"),
  }));

async function main() {
  const role = roleOf(process.argv);
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const mainFixture = mainFixturesOf(repoRoot);
  const reports = join(repoRoot, ".logs/apm-gate");
  mkdirSync(reports, { recursive: true });

  const canaryReport = join(reports, "canaries.json");
  const run = await captureAll(repoRoot, caseNames, recordingOf(process.argv));
  await vitestRun(
    repoRoot,
    ["bash", "scripts/run-apm-canary.sh"],
    [],
    canaryReport,
  );
  const { verdicts, outDir } = run;
  const captured = run.status === "captured";
  const captures = !captured
    ? caseNames.map((name) => ({ name, result: "throttled" }))
    : [...verdicts].map(([name, result]) => ({
        name,
        result,
        text: CAPTURED.has(result)
          ? readFileSync(join(outDir, name), "utf8")
          : undefined,
        main: mainFixture(name),
      }));
  const refreshed = captured ? writeChanged(repoRoot, outDir, verdicts) : [];

  const testReport = join(reports, "tests.json");
  await vitestRun(
    repoRoot,
    ["pnpm", "exec", "vitest", "run"],
    Object.keys(GATE_LANES).flatMap((lane) => ["--project", lane]),
    testReport,
  );

  const { verdict, summary } = decide({
    captures,
    failedCanaries: failedIn(canaryReport, repoRoot, "canaries"),
    failedTests: failedIn(testReport, repoRoot, "tests"),
    testFiles: testFilesOf(repoRoot),
    role,
  });
  writeFileSync(
    join(reports, "verdict.json"),
    `${JSON.stringify({ role, verdict, summary, refreshed, captures: captured ? Object.fromEntries(verdicts) : {}, exits: captured ? Object.fromEntries(run.exits) : {} }, null, 2)}\n`,
  );
  console.log(`\napm gate: ${verdict}`);
  for (const { kind, name } of summary) console.log(`- ${kind}: ${name}`);
  process.exit(verdict === "merge" ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
