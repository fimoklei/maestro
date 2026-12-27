import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { GhCliAdapter } from "../../packages/core/src/harness/gh-cli-adapter";
import { ghPullsPath } from "../../scripts/smoke-gh.mjs";
import { guardGhWrites } from "../../scripts/smoke-gh-guard.mjs";

const windows = process.platform === "win32";
const origin = { host: "github.com", ownerRepo: "fimoklei/some-harness" };
const proposal = {
  head: "maestro/tdd",
  base: "main",
  title: 'Say "hi" & echo %PATH% > x',
  body: "First line\nSecond line",
};

function tempFolder() {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "smoke guard ")));
  onTestFinished(() =>
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 }),
  );
  return folder;
}

const withoutGh = (path: string) =>
  path
    .split(delimiter)
    .filter((dir) => !["gh", "gh.exe"].some((f) => existsSync(join(dir, f))))
    .join(delimiter);

function realGhRecordingItsCalls(answer: string) {
  const folder = tempFolder();
  const log = join(folder, "calls.log");
  const recorder = join(folder, "recorder.mjs");
  const command = join(folder, windows ? "gh.exe" : "gh");
  const isThisCommand = windows
    ? `process.execPath === ${JSON.stringify(command)}`
    : "true";
  const args = windows
    ? "[basename(process.argv[1]), ...process.argv.slice(2)]"
    : "process.argv.slice(2)";
  writeFileSync(
    recorder,
    `import { appendFileSync } from "node:fs";
import { basename } from "node:path";
if (${isThisCommand}) {
  appendFileSync(${JSON.stringify(log)}, JSON.stringify(${args}) + "\\n");
  process.stdout.write(${JSON.stringify(answer)});
  process.exit(0);
}
`,
  );
  if (windows) {
    copyFileSync(process.execPath, command);
    vi.stubEnv("NODE_OPTIONS", `--import=${pathToFileURL(recorder).href}`);
  } else {
    writeFileSync(
      command,
      `#!/bin/sh\nexec "${process.execPath}" "${recorder}" "$@"\n`,
      { mode: 0o755 },
    );
  }
  vi.stubEnv(
    "PATH",
    `${folder}${delimiter}${withoutGh(process.env.PATH ?? "")}`,
  );
  return {
    calls: (): string[][] =>
      existsSync(log)
        ? readFileSync(log, "utf8")
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
        : [],
  };
}

function guardThisProcess(sandboxDir: string) {
  const env = { ...process.env };
  const guarded = guardGhWrites(env, { sandboxDir });
  for (const [name, value] of Object.entries(env))
    if (process.env[name] !== value) vi.stubEnv(name, value);
  return guarded;
}

describe("the gh guard of a smoke run", () => {
  it("is what a proposal starts, so the real gh sees no pull request", async () => {
    const real = realGhRecordingItsCalls(
      "https://github.com/fimoklei/some-harness/pull/1\n",
    );
    await new GhCliAdapter().createRequest(origin, proposal);
    expect(real.calls()).toEqual([
      expect.arrayContaining(["pr", "create", proposal.title, proposal.body]),
    ]);

    expect(guardThisProcess(tempFolder())).toBe(true);
    const outcome = await new GhCliAdapter().createRequest(origin, proposal);

    expect(outcome).toMatchObject({ ok: false });
    expect(real.calls()).toHaveLength(1);
  });

  it("hands a read to the real gh, argument for argument", async () => {
    const real = realGhRecordingItsCalls('{"login":"fimoklei"}');
    await new GhCliAdapter().readViewer(origin);

    guardThisProcess(tempFolder());

    expect(await new GhCliAdapter().readViewer(origin)).toEqual({
      outcome: "read",
      login: "fimoklei",
    });
    const [unguarded, guarded, ...more] = real.calls();
    expect(guarded).toEqual(unguarded);
    expect(more).toEqual([]);
  });

  it("answers a scenario's pull requests from the sandbox", async () => {
    const real = realGhRecordingItsCalls("");
    const sandbox = tempFolder();
    guardThisProcess(sandbox);
    writeFileSync(ghPullsPath(sandbox), "[]");

    expect(
      await new GhCliAdapter().readReviews(origin, ["maestro/tdd"]),
    ).toEqual({ outcome: "read", requests: [] });
    expect(real.calls()).toEqual([]);
  });

  it("refuses the run when the guard cannot be placed", () => {
    const real = realGhRecordingItsCalls("");
    const sandbox = tempFolder();
    writeFileSync(join(sandbox, "bin"), "a file where the guard belongs");

    expect(() => guardThisProcess(sandbox)).toThrow();
    expect(real.calls()).toEqual([]);
  });

  it("refuses the run when the gh that starts does not answer as the guard", () => {
    const real = realGhRecordingItsCalls("");
    const notNode = windows
      ? join(process.env.SystemRoot ?? "", "System32", "whoami.exe")
      : "/bin/echo";

    expect(() =>
      guardGhWrites(
        { ...process.env },
        { sandboxDir: tempFolder(), node: notNode },
      ),
    ).toThrow("gh writes are not guarded");
    expect(real.calls()).toEqual([]);
  });

  it("guards nothing on a computer without gh", () => {
    vi.stubEnv("PATH", withoutGh(process.env.PATH ?? ""));
    const sandbox = tempFolder();

    expect(guardThisProcess(sandbox)).toBe(false);
    expect(existsSync(join(sandbox, "bin"))).toBe(false);
  });
});
