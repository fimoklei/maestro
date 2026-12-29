import { describe, expect, it } from "vitest";
import { copyCatalogue } from "./copy-catalogue";
import { machine, named, phrase } from "./ui/phrase";

describe("copy catalogue", () => {
  it("lists each example under its label, in the order given", () => {
    expect(
      copyCatalogue("dialog-copy.ts", [
        ["Restore title", "Restore tdd"],
        ["Discard hint", "If the next release changes, nothing is discarded."],
      ]),
    ).toBe(`# dialog-copy.ts

## Restore title

Restore tdd

## Discard hint

If the next release changes, nothing is discarded.
`);
  });

  it("renders a phrase as the plain text the reader sees", () => {
    expect(
      copyCatalogue("dialog-copy.ts", [
        [
          "Release description",
          phrase`This publishes ${named("tdd")} as ${machine("v2.0.0")}.`,
        ],
      ]),
    ).toBe(`# dialog-copy.ts

## Release description

This publishes tdd as v2.0.0.
`);
  });

  it("lays a notice out as heading, body, detail and items", () => {
    expect(
      copyCatalogue("dialog-copy.ts", [
        [
          "Root SKILL.md",
          {
            label: "SKILL.md at the Harness root",
            message: phrase`Remove SKILL.md from ${machine("main")}.`,
            detail: "Every target would get the whole Harness.",
            items: ["skills/tdd", phrase`${machine("skills/research")}`],
          },
        ],
        [
          "Short notice",
          { label: "Changes not checked", message: "Copy them first." },
        ],
      ]),
    ).toBe(`# dialog-copy.ts

## Root SKILL.md

- Heading: SKILL.md at the Harness root
- Body: Remove SKILL.md from main.
- Detail: Every target would get the whole Harness.
- Items:
  - skills/tdd
  - skills/research

## Short notice

- Heading: Changes not checked
- Body: Copy them first.
`);
  });

  it("lists a notice's sentence about the whole run apart from its body", () => {
    expect(
      copyCatalogue("dialog-copy.ts", [
        [
          "Refused",
          {
            label: "Linked skill folder",
            wholeRun: "Nothing was packed.",
            message: "Copy them first.",
          },
        ],
      ]),
    ).toBe(`# dialog-copy.ts

## Refused

- Heading: Linked skill folder
- Whole run: Nothing was packed.
- Body: Copy them first.
`);
  });

  it("writes paragraphs shown together as separate paragraphs", () => {
    expect(
      copyCatalogue("dialog-copy.ts", [
        [
          "Discard body",
          [
            phrase`This replaces ${named("tdd")}.`,
            "Deployed copies remain unchanged.",
          ],
        ],
      ]),
    ).toBe(`# dialog-copy.ts

## Discard body

This replaces tdd.

Deployed copies remain unchanged.
`);
  });

  it("refuses two examples under one label", () => {
    expect(() =>
      copyCatalogue("dialog-copy.ts", [
        ["Title", "Restore tdd"],
        ["Title", "Restore research"],
      ]),
    ).toThrow("Two examples are labelled Title");
  });
});
