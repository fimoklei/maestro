import {
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished } from "vitest";

type Answer = { stdout?: string; stderr?: string; exitCode: number };

export function ghThatAnswers({ stdout = "", stderr = "", exitCode }: Answer) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "fake-gh.")));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const windows = process.platform === "win32";
  const script = join(dir, "answer.cjs");
  const answer = [
    `require("node:fs").writeSync(1, ${JSON.stringify(stdout)});`,
    `require("node:fs").writeSync(2, ${JSON.stringify(stderr)});`,
    `process.exit(${exitCode});`,
  ].join("\n");
  writeFileSync(
    script,
    windows ? `if (process.argv0 === "gh") {\n${answer}\n}\n` : answer,
  );
  if (windows) symlinkSync(process.execPath, join(dir, "gh.exe"), "file");
  else
    writeFileSync(
      join(dir, "gh"),
      `#!/bin/sh\nexec "${process.execPath}" "${script}"\n`,
      { mode: 0o755 },
    );
  return {
    PATH: dir,
    Path: dir,
    ...(windows && {
      NODE_OPTIONS: `--require "${script.replaceAll("\\", "/")}"`,
    }),
  };
}
