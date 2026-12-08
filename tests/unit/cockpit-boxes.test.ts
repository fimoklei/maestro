import { describe, expect, it } from "vitest";
import { boxesReport, boxesScript } from "../../scripts/cockpit-boxes.mjs";

type Rect = { x: number; y: number; width: number; height: number };

function measure(selector: string, found: { rect: Rect; text: string }[]) {
  const asked: string[] = [];
  const document = {
    querySelectorAll: (query: string) => {
      asked.push(query);
      return found.map(({ rect, text }) => ({
        innerText: text,
        getBoundingClientRect: () => rect,
      }));
    },
  };
  const boxes = new Function("document", `return ${boxesScript(selector)};`)(
    document,
  );
  return { boxes, asked };
}

describe("boxesScript", () => {
  it("measures every match of the exact selector, rounded, with its text on one line", () => {
    const selector = 'li > :nth-child(2)[data-x="a b"]';
    const { boxes, asked } = measure(selector, [
      {
        rect: { x: 10.4, y: 20.6, width: 50.5, height: 18 },
        text: " v2.0.0\n ",
      },
      { rect: { x: 10, y: 44, width: 48, height: 18 }, text: "v1.0.0" },
    ]);

    expect(asked).toEqual([selector]);
    expect(boxes).toEqual([
      { x: 10, y: 21, width: 51, height: 18, text: "v2.0.0" },
      { x: 10, y: 44, width: 48, height: 18, text: "v1.0.0" },
    ]);
  });
});

describe("boxesReport", () => {
  it("lists each box and says the left edges line up", () => {
    expect(
      boxesReport("li .release", [
        { x: 10, y: 21, width: 51, height: 18, text: "v2.0.0" },
        { x: 10, y: 44, width: 48, height: 18, text: "v1.0.0" },
      ]),
    ).toBe(
      [
        "li .release · 2 matches · left edges line up at x=10",
        "  x=10 y=21 w=51 h=18  v2.0.0",
        "  x=10 y=44 w=48 h=18  v1.0.0",
      ].join("\n"),
    );
  });

  it("names every left edge when they differ", () => {
    expect(
      boxesReport("li .release", [
        { x: 10, y: 21, width: 51, height: 18, text: "v2.0.0" },
        { x: 14, y: 44, width: 48, height: 18, text: "" },
      ]).split("\n")[0],
    ).toBe("li .release · 2 matches · left edges differ: x=10, 14");
  });

  it("says nothing matches", () => {
    expect(boxesReport("li .missing", [])).toBe("li .missing · no match");
  });
});
