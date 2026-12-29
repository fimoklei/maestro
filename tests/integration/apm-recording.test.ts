import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import ts from "typescript-6";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import {
  apmVersion,
  type Capture,
  caseNames,
} from "../../scripts/apm-record.mjs";
import {
  cacheKey,
  obtainRecording,
  RECORDING_CODE,
} from "../../scripts/apm-recording.mjs";
import { captureAll, judge } from "../../scripts/capture-apm-fixtures.mjs";
import { fakeApm } from "../helpers/fake-apm";

const VERSION = "Agent Package Manager (APM) CLI version 0.40.3 (abc1234)";
const RESET = Date.UTC(2026, 8, 30, 22, 6, 17) / 1000;

const complete = (): Capture[] =>
  caseNames.map((name) => ({ name, text: `output of ${name}\n`, exit: 0 }));

const withFirst = (first: Capture): Capture[] => [
  first,
  ...complete().slice(1),
];

const [firstName = ""] = caseNames;

const quotaLeft = (remaining: number) =>
  vi.stubGlobal("fetch", async () => ({
    ok: true,
    json: async () => ({ resources: { core: { remaining, reset: RESET } } }),
  }));

const noQuotaCheck = () =>
  vi.stubGlobal("fetch", async () => {
    throw new Error("checked the quota");
  });

function world() {
  const repoRoot = mkdtempSync(join(tmpdir(), "apm-recording."));
  onTestFinished(() => rmSync(repoRoot, { recursive: true, force: true }));
  for (const path of RECORDING_CODE) {
    mkdirSync(dirname(join(repoRoot, path)), { recursive: true });
    cpSync(path, join(repoRoot, path));
  }
  const file = join(repoRoot, ".logs/apm-recording/recording.json");
  const obtain = (captures: Capture[], version = VERSION) =>
    obtainRecording({
      version,
      file,
      repoRoot,
      record: async () => captures,
    });
  return { repoRoot, file, obtain };
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  quotaLeft(60);
});

describe("obtainRecording", () => {
  it("reuses a complete recording without a quota check", async () => {
    const { obtain } = world();
    const first = await obtain(complete());
    noQuotaCheck();

    const second = await obtain([]);

    expect(first).toEqual({ status: "recorded", recording: complete() });
    expect(second).toEqual({ status: "reused", recording: complete() });
  });

  it("reuses a recording whose command failed: its exit is evidence", async () => {
    const { obtain } = world();
    const captures = withFirst({ name: firstName, text: "[x] no\n", exit: 1 });
    await obtain(captures);

    expect(await obtain([])).toEqual({ status: "reused", recording: captures });
  });

  it("records again on another apm version", async () => {
    const { obtain } = world();
    await obtain(complete());

    const again = await obtain(complete(), VERSION.replace("0.40.3", "0.41.0"));

    expect(again.status).toBe("recorded");
  });

  it.each(RECORDING_CODE)("records again after %s changed", async (path) => {
    const { repoRoot, obtain } = world();
    await obtain(complete());
    appendFileSync(join(repoRoot, path), "\nexport const changed = 1;\n");

    expect((await obtain(complete())).status).toBe("recorded");
  });

  it.each<[string, Capture[]]>([
    [
      "throttled",
      withFirst({
        name: firstName,
        text: "[i] GitHub API rate limit hit while checking github.com\n",
        exit: 0,
      }),
    ],
    ["failed", withFirst({ name: firstName, error: "setup failed" })],
    ["killed", withFirst({ name: firstName, text: "[+] do", exit: null })],
    ["partial", complete().slice(1)],
  ])("returns a %s recording but keeps no copy", async (_, captures) => {
    const { file, obtain } = world();

    const obtained = await obtain(captures);

    expect(obtained).toEqual({ status: "recorded", recording: captures });
    expect(existsSync(file)).toBe(false);
    expect((await obtain(complete())).status).toBe("recorded");
  });

  it.each([
    ["is no JSON", "{"],
    ["has another shape", '{"captures": 7}'],
  ])("records when the stored file %s", async (_, stored) => {
    const { file, obtain } = world();
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, stored);

    expect((await obtain(complete())).status).toBe("recorded");
    expect((await obtain([])).status).toBe("reused");
  });

  it("removes an invalid stored recording when the new one is not kept", async () => {
    const { file, obtain } = world();
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, "{");

    await obtain([]);

    expect(existsSync(file)).toBe(false);
  });

  it("neither reads nor keeps a recording without a file", async () => {
    const { repoRoot } = world();
    const options = { version: VERSION, file: null, repoRoot };
    await obtainRecording({ ...options, record: async () => complete() });

    const again = await obtainRecording({ ...options, record: async () => [] });

    expect(again).toEqual({ status: "recorded", recording: [] });
  });

  it("says the quota is short when GitHub names no reset", async () => {
    const { obtain } = world();
    vi.stubGlobal("fetch", async () => ({ ok: false }));

    expect(await obtain(complete())).toMatchObject({
      status: "quota-short",
      quota: { ok: false, remaining: null },
    });
  });

  it("waits for the reset when the quota is short and nothing is stored", async () => {
    vi.useFakeTimers({ now: RESET * 1000 - 60_000 });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { obtain } = world();
    quotaLeft(0);
    const obtained = obtain(complete());
    await vi.advanceTimersByTimeAsync(80_000);
    quotaLeft(60);
    await vi.advanceTimersByTimeAsync(10_000);

    expect((await obtained).status).toBe("recorded");
  });
});

describe("the recording key", () => {
  const relativeImportsOf = (path: string): string[] =>
    ts
      .preProcessFile(readFileSync(path, "utf8"))
      .importedFiles.map(({ fileName }) => fileName)
      .filter((specifier) => specifier.startsWith("."))
      .map((specifier) => posix.join(posix.dirname(path), specifier));

  it("covers every file the recording code imports", () => {
    expect(RECORDING_CODE).toContain("scripts/apm-record.mjs");
    expect(
      RECORDING_CODE.flatMap(relativeImportsOf).filter(
        (path) => !RECORDING_CODE.includes(path),
      ),
    ).toEqual([]);
  });

  const keyOf = (pull: string) =>
    cacheKey({ version: VERSION, repoRoot: ".", pull });

  it("is a valid cache key that names the pull request and the apm version", () => {
    expect(keyOf("2340")).toMatch(
      /^apm-recording-pr-2340-[\w.-]*0\.40\.3[\w.-]*$/,
    );
  });

  it("differs per pull request, also on one branch", () => {
    expect(keyOf("2218")).not.toBe(keyOf("2222"));
  });

  it("names a pull request from a fork, which has no number here", () => {
    expect(keyOf("")).toMatch(/^apm-recording-pr-fork-/);
  });
});

describe("judge", () => {
  const committed = (name: string) => `output of ${name}\n`;
  const exits = new Map(caseNames.map((name) => [name, 0]));
  const resultOf = (
    recording: Capture[],
    against: Parameters<typeof judge>[1],
  ) => judge(recording, against)[0]?.result;

  it("judges a reused recording against the fixtures of this run", async () => {
    const { obtain } = world();
    await obtain(complete());
    const reused = await obtain([]);
    if (reused.status !== "reused") throw new Error(reused.status);

    expect(resultOf(reused.recording, { committed, exits })).toBe("same");
    expect(
      resultOf(reused.recording, { committed: () => "changed\n", exits }),
    ).toBe("differs");
    expect(resultOf(reused.recording, { committed: () => null, exits })).toBe(
      "new",
    );
  });

  it("gives a changed exit the same results fresh and reused", async () => {
    const { obtain } = world();
    const fresh = await obtain(
      withFirst({ name: firstName, text: committed(firstName), exit: 3 }),
    );
    const reused = await obtain([]);
    if (fresh.status !== "recorded" || reused.status !== "reused")
      throw new Error(`${fresh.status}, ${reused.status}`);

    const judged = judge(reused.recording, { committed, exits });

    expect(judged[0]).toEqual({
      name: firstName,
      result: "exit-mismatch",
      exit: 3,
    });
    expect(judged).toEqual(judge(fresh.recording, { committed, exits }));
  });

  it("names the error of a case that could not run", () => {
    expect(
      judge([{ name: "apm-a.txt", error: "setup failed" }], {
        committed,
        exits,
      }),
    ).toEqual([
      { name: "apm-a.txt", result: "error: setup failed", exit: null },
    ]);
  });
});

describe("captureAll", () => {
  it("gives a verdict and a capture file for every case of a reused recording", async () => {
    fakeApm();
    const { repoRoot, file, obtain } = world();
    const fixtures = join(repoRoot, "tests/fixtures");
    mkdirSync(fixtures, { recursive: true });
    writeFileSync(
      join(fixtures, "README.md"),
      caseNames
        .map((name) => `| \`${name}\` | \`apm\` | none | 0 | out |\n`)
        .join(""),
    );
    for (const { name, text = "" } of complete())
      writeFileSync(join(fixtures, name), text);
    writeFileSync(join(fixtures, firstName), "changed\n");
    await obtain(complete(), apmVersion());
    noQuotaCheck();

    const run = await captureAll(repoRoot, caseNames, file);
    if (run.status !== "captured") throw new Error(run.status);

    expect([...run.verdicts]).toEqual(
      caseNames.map((name) => [name, name === firstName ? "differs" : "same"]),
    );
    expect([...run.exits]).toEqual(caseNames.map((name) => [name, 0]));
    expect(readdirSync(run.outDir).sort()).toEqual([...caseNames].sort());
    expect(readFileSync(join(run.outDir, firstName), "utf8")).toBe(
      `output of ${firstName}\n`,
    );
  });
});
