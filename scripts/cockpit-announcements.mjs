import { fileURLToPath } from "node:url";
import {
  browserSession,
  requireCockpit,
  runBrowserCheck,
} from "./browser-check.mjs";

const TAG = "cockpit:announcements";

const READ_REGION = `[...document.querySelectorAll("[role=status]")].filter((region) => region.classList.contains("sr-only")).map((region) => region.textContent).join(" | ")`;

export function startScript() {
  return `(() => {
  const start = performance.now();
  let last = ${READ_REGION};
  const log = [{ ms: 0, text: last }];
  window.__cockpitAnnouncements?.observer.disconnect();
  const observer = new MutationObserver(() => {
    const text = ${READ_REGION};
    if (text === last) return;
    last = text;
    log.push({ ms: Math.round(performance.now() - start), text });
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  window.__cockpitAnnouncements = { log, observer };
  return last;
})()`;
}

export function readScript() {
  return "window.__cockpitAnnouncements?.log ?? null";
}

function main([command]) {
  return runBrowserCheck(
    TAG,
    browserSession(),
    async ({ session, browse, fail }) => {
      await requireCockpit();
      if (command === "start") {
        const now = JSON.parse(browse("eval", startScript()));
        console.error(`[${TAG}] session ${session} · recording`);
        console.log(`0 ms  ${now}`);
        return;
      }
      if (command !== undefined)
        fail(
          "give start, or nothing to print: pnpm cockpit:announcements [start]",
        );
      const log = JSON.parse(browse("eval", readScript()));
      if (log === null)
        fail(
          "nothing recorded: run `pnpm cockpit:announcements start` first, on the page you check",
        );
      console.error(`[${TAG}] session ${session}`);
      console.log(log.map(({ ms, text }) => `${ms} ms  ${text}`).join("\n"));
    },
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
