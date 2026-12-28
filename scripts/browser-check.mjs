import { realpathSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cockpitUrls } from "./cockpit-ports.mjs";
import { runAgentBrowser } from "./lib/agent-browser.mjs";

class CheckRefusal extends Error {}

function refuse(message) {
  throw new CheckRefusal(message);
}

export function browserSession(purpose) {
  const worktree = basename(
    realpathSync(join(dirname(fileURLToPath(import.meta.url)), "..")),
  );
  const session = ["maestro", purpose, worktree]
    .filter((part) => part !== undefined)
    .join("-");
  const browseWithInput = (input, ...args) =>
    runAgentBrowser(["--session", session, ...args], {
      encoding: "utf8",
      input,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  const browse = (...args) => browseWithInput("", ...args);
  return { session, browse, browseWithInput };
}

export function browserFailure(failure) {
  return String(failure.stderr || failure.message)
    .trim()
    .split("\n")[0];
}

export async function requireCockpit() {
  const { web } = cockpitUrls();
  try {
    await fetch(web, { signal: AbortSignal.timeout(5_000) });
  } catch {
    refuse(`no cockpit answers at ${web} — start \`pnpm smoke\` first`);
  }
  return web;
}

export async function runBrowserCheck(tag, { session, browse }, task) {
  try {
    await task({ session, browse, fail: refuse });
  } catch (failure) {
    const reason =
      failure instanceof CheckRefusal
        ? failure.message
        : `agent-browser failed in session ${session}: ${browserFailure(failure)}`;
    console.error(`[${tag}] ${reason}`);
    process.exitCode = 1;
  }
}
