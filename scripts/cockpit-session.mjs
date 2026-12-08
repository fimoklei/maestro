import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cockpitUrls } from "./cockpit-ports.mjs";

export function failWith(tag) {
  return (message) => {
    console.error(`[${tag}] ${message}`);
    process.exit(1);
  };
}

export function worktreeBrowser(tag) {
  const fail = failWith(tag);
  const repoRoot = realpathSync(
    join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  const session = `maestro-${basename(repoRoot)}`;
  const browse = (...args) => {
    try {
      return execFileSync("agent-browser", ["--session", session, ...args], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    } catch (failure) {
      const reason = String(failure.stderr ?? failure.message).trim();
      return fail(
        `agent-browser failed in session ${session}: ${reason.split("\n")[0]}`,
      );
    }
  };
  return { session, browse, fail };
}

export async function cockpitSession(tag) {
  const { web } = cockpitUrls();
  try {
    await fetch(web, { signal: AbortSignal.timeout(5_000) });
  } catch {
    failWith(tag)(`no cockpit answers at ${web} — start \`pnpm smoke\` first`);
  }
  return worktreeBrowser(tag);
}
