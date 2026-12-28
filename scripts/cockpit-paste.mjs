import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  browserSession,
  requireCockpit,
  runBrowserCheck,
} from "./browser-check.mjs";

const TAG = "cockpit:paste";

export function pasteScript(selector, text) {
  return `(() => {
  const field = document.querySelector(${JSON.stringify(selector)});
  if (field === null) return null;
  const text = ${JSON.stringify(text)};
  field.focus();
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", text);
  const left = field.dispatchEvent(
    new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
  );
  if (left) document.execCommand("insertText", false, text);
  return true;
})()`;
}

export function valueScript(selector) {
  return `document.querySelector(${JSON.stringify(selector)})?.value ?? null`;
}

function main([selector, path]) {
  const text = selector && path ? readFileSync(path, "utf8") : null;
  return runBrowserCheck(
    TAG,
    browserSession(),
    async ({ session, browse, fail }) => {
      if (text === null)
        fail(
          "give a CSS selector and a file: pnpm cockpit:paste '[role=dialog] textarea' prompt.md",
        );
      await requireCockpit();
      const pasted = JSON.parse(browse("eval", pasteScript(selector, text)));
      if (pasted === null)
        fail(`nothing matches ${selector} on ${browse("get", "url")}`);
      console.error(`[${TAG}] session ${session}`);
      console.log(JSON.parse(browse("eval", valueScript(selector))));
    },
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
