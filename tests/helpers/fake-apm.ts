import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { onTestFinished, vi } from "vitest";

export type FakeApmRun = {
  command: string;
  env: Record<string, string | undefined>;
};

const COMMAND_FILES = ["apm", "apm.com", "apm.exe", "apm.cmd", "apm.bat"];

const withoutApm = (path: string) =>
  path
    .split(delimiter)
    .filter((dir) => !COMMAND_FILES.some((name) => existsSync(join(dir, name))))
    .join(delimiter);

const recorder = (log: string) => `
const { appendFileSync } = require("node:fs");
const { basename } = require("node:path");
const record = (command) => {
  appendFileSync(${JSON.stringify(log)}, JSON.stringify({ command, env: process.env }) + "\\n");
  process.exit(0);
};
if (process.argv0 === "apm") record(basename(process.argv[1]));
if (process.argv[1] === __filename) record(process.argv[2]);
`;

export function fakeApm() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "fake-apm.")));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const log = join(dir, "runs.log");
  const script = join(dir, "record.cjs");
  writeFileSync(script, recorder(log));

  const windows = process.platform === "win32";
  const command = join(dir, windows ? "apm.exe" : "apm");
  if (windows) {
    symlinkSync(process.execPath, command, "file");
    vi.stubEnv("NODE_OPTIONS", `--require "${script.replaceAll("\\", "/")}"`);
  } else {
    writeFileSync(
      command,
      `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`,
      { mode: 0o755 },
    );
  }
  vi.stubEnv("PATH", `${dir}${delimiter}${withoutApm(process.env.PATH ?? "")}`);

  const runs = (): FakeApmRun[] =>
    existsSync(log)
      ? readFileSync(log, "utf8")
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line))
      : [];
  return { dir, command, runs };
}
