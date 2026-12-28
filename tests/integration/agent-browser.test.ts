import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runAgentBrowser } from "../../scripts/lib/agent-browser.mjs";

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "maestro-agent-browser-"));
  vi.stubEnv("PATH", folder);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
});

function installNodeAsAgentBrowser() {
  if (process.platform === "win32") {
    const bin = join(folder, "node_modules", "agent-browser", "bin");
    mkdirSync(bin, { recursive: true });
    copyFileSync(process.execPath, join(bin, "agent-browser-win32-x64.exe"));
    return;
  }
  writeFileSync(
    join(folder, "agent-browser"),
    `#!/bin/sh\nexec "${process.execPath}" "$@"\n`,
    { mode: 0o755 },
  );
}

it("passes each argument on unchanged", () => {
  installNodeAsAgentBrowser();
  const args = [
    'aside[aria-label$=" detail"] > [role="img"]',
    "it's 100% & <b>|^ %PATH% $HOME",
    'C:\\a folder\\"quoted"\\',
    "",
  ];

  const printed = runAgentBrowser(
    ["-e", "console.log(JSON.stringify(process.argv.slice(1)))", ...args],
    { encoding: "utf8" },
  );

  expect(JSON.parse(printed)).toEqual(args);
});

it("keeps what the program printed when it fails", () => {
  installNodeAsAgentBrowser();

  expect(() =>
    runAgentBrowser(["-e", "console.error('no match'); process.exit(1)"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  ).toThrow(
    expect.objectContaining({ stderr: expect.stringContaining("no match") }),
  );
});

it("says agent-browser is missing and how to install it", () => {
  expect(() => runAgentBrowser(["open"], { encoding: "utf8" })).toThrow(
    "agent-browser is not installed: run `npm install -g agent-browser`, then `agent-browser install`",
  );
});

it.runIf(process.platform === "win32")(
  "finds the program past an unreachable folder and an empty download",
  () => {
    installNodeAsAgentBrowser();
    const broken = join(folder, "broken");
    mkdirSync(broken);
    writeFileSync(join(broken, "agent-browser.exe"), "");
    vi.stubEnv("PATH", ["\\\\127.0.0.1\\nope", broken, folder].join(";"));

    expect(
      runAgentBrowser(["-p", "'started'"], { encoding: "utf8" }).trim(),
    ).toBe("started");
  },
);
