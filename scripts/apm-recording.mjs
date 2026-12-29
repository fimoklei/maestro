import { createHash } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";

import { apmVersion, caseNames } from "./apm-record.mjs";
import { checkQuota, waitForReset } from "./github-quota.mjs";

export const RECORDING_CODE = [
  "scripts/apm-record.mjs",
  "scripts/lib/sandbox-home-env.mjs",
];

const RECORDING_FILE = ".logs/apm-recording/recording.json";

function recordingKey({ version, repoRoot }) {
  const hash = createHash("sha256").update(version);
  for (const path of RECORDING_CODE)
    hash.update(`\0${path}\0`).update(readFileSync(join(repoRoot, path)));
  const readable = version.replace(/[^\w.]+/g, "-");
  return `${readable}-${hash.digest("hex")}`;
}

export const cacheKey = ({ version, repoRoot, pull }) =>
  `apm-recording-pr-${pull || "fork"}-${recordingKey({ version, repoRoot })}`;

const THROTTLE_LINE = "GitHub API rate limit hit";

export const isThrottled = (text) => text.includes(THROTTLE_LINE);

const CompleteCapture = z.object({
  name: z.enum(caseNames),
  text: z.string().refine((text) => !isThrottled(text)),
  exit: z.int(),
});

const CompleteRecording = z
  .array(CompleteCapture)
  .refine((captures) =>
    caseNames.every((name) => captures.some((each) => each.name === name)),
  );

const Stored = z.object({ key: z.string(), recording: CompleteRecording });

function storedRecording(file, key) {
  try {
    const stored = Stored.parse(JSON.parse(readFileSync(file, "utf8")));
    return stored.key === key ? stored.recording : null;
  } catch {
    return null;
  }
}

function keep(file, key, recording) {
  rmSync(file, { force: true });
  if (!CompleteRecording.safeParse(recording).success) return false;
  mkdirSync(dirname(file), { recursive: true });
  const unfinished = `${file}.tmp`;
  writeFileSync(unfinished, JSON.stringify({ key, recording }));
  renameSync(unfinished, file);
  return true;
}

const MEASURED_RUN_CALLS = 29;
const QUOTA_MARGIN = 7;
export const FULL_RUN_QUOTA = MEASURED_RUN_CALLS + QUOTA_MARGIN;

const QUOTA_CHECKS = 3;

async function quotaForRun() {
  let quota = await checkQuota(FULL_RUN_QUOTA);
  for (let check = 1; check < QUOTA_CHECKS; check += 1) {
    const wait = waitForReset(quota, Date.now());
    if (quota.ok || wait === null) break;
    console.log(
      `anonymous GitHub quota: ${quota.remaining} left, need ${FULL_RUN_QUOTA}; waiting for the reset at ${quota.resetAt}`,
    );
    await new Promise((done) => setTimeout(done, wait));
    quota = await checkQuota(FULL_RUN_QUOTA);
  }
  console.log(
    `anonymous GitHub quota for the captures: ${quota.remaining ?? "unknown"} left, need ${FULL_RUN_QUOTA}`,
  );
  return quota;
}

export async function obtainRecording({ version, file, repoRoot, record }) {
  const key = recordingKey({ version, repoRoot });
  const stored = file === null ? null : storedRecording(file, key);
  if (stored) {
    console.log(`apm captures: reused ${key}`);
    return { status: "reused", recording: stored };
  }
  const quota = await quotaForRun();
  if (!quota.ok) return { status: "quota-short", quota };
  const recording = await record();
  const kept = file !== null && keep(file, key, recording);
  console.log(
    `apm captures: recorded in this run, ${kept ? `kept as ${key}` : "not kept for reuse"}`,
  );
  return { status: "recorded", recording };
}

function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const output = process.env.GITHUB_OUTPUT;
  if (!output) {
    console.error("apm-recording: GITHUB_OUTPUT is not set");
    process.exit(2);
  }
  const key = cacheKey({
    version: apmVersion(),
    repoRoot,
    pull: process.env.PR_NUMBER,
  });
  appendFileSync(output, `key=${key}\nfile=${RECORDING_FILE}\n`);
  console.log(`cache key: ${key}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
