import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { win32 } from "node:path";

const WINDOWS_PROGRAMS = [
  "agent-browser.exe",
  "node_modules\\agent-browser\\bin\\agent-browser-win32-x64.exe",
  "node_modules\\agent-browser\\node_modules\\@agent-browser\\cli-win32-x64-msvc\\bin\\agent-browser.exe",
];

export function findAgentBrowser({ platform, path, isFile }) {
  if (platform !== "win32") return "agent-browser";
  const programs = (path ?? "")
    .split(win32.delimiter)
    .filter((folder) => folder !== "")
    .flatMap((folder) =>
      WINDOWS_PROGRAMS.map((program) => win32.join(folder, program)),
    );
  return programs.find(isFile) ?? null;
}

function isFilledFile(path) {
  try {
    const found = statSync(path);
    return found.isFile() && found.size > 0;
  } catch {
    return false;
  }
}

const notInstalled = () =>
  new Error(
    "agent-browser is not installed: run `npm install -g agent-browser`, then `agent-browser install`",
  );

export function runAgentBrowser(args, options) {
  const program = findAgentBrowser({
    platform: process.platform,
    path: process.env.PATH,
    isFile: isFilledFile,
  });
  if (program === null) throw notInstalled();
  try {
    return execFileSync(program, args, options);
  } catch (failure) {
    throw failure.code === "ENOENT" ? notInstalled() : failure;
  }
}
