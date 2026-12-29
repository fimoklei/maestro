import { fileURLToPath } from "node:url";
import { browserSession, runBrowserCheck } from "./browser-check.mjs";

const TAG = "cockpit:boxes";
const TEXT_LIMIT = 40;

export function boxesScript(selector) {
  return `[...document.querySelectorAll(${JSON.stringify(selector)})].map((element) => {
  const box = element.getBoundingClientRect();
  return {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height),
    text: element.innerText.trim().replace(/\\s+/g, " ").slice(0, ${TEXT_LIMIT}),
  };
})`;
}

function leftEdges(boxes) {
  const edges = [...new Set(boxes.map((box) => box.x))];
  return edges.length === 1
    ? `left edges line up at x=${edges[0]}`
    : `left edges differ: x=${edges.join(", ")}`;
}

export function boxesReport(selector, boxes) {
  if (boxes.length === 0) return `${selector} · no match`;
  return [
    `${selector} · ${boxes.length} matches · ${leftEdges(boxes)}`,
    ...boxes.map(({ x, y, width, height, text }) =>
      `  x=${x} y=${y} w=${width} h=${height}  ${text}`.trimEnd(),
    ),
  ].join("\n");
}

function main(selectors) {
  return runBrowserCheck(TAG, browserSession(), ({ session, browse, fail }) => {
    if (selectors.length === 0)
      fail(
        "give one or more CSS selectors: pnpm cockpit:boxes 'li > :nth-child(2)' 'li > :nth-child(3)'",
      );
    console.error(`[${TAG}] session ${session} · ${browse("get", "url")}`);
    for (const selector of selectors)
      console.log(
        boxesReport(
          selector,
          JSON.parse(browse("eval", boxesScript(selector))),
        ),
      );
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
