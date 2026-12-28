import { join } from "node:path";
import { expect, it } from "vitest";
import { sourceFiles } from "../../scripts/lib/source-files.mjs";

const REPO = join(import.meta.dirname, "../..");
const HELPER = "scripts/lib/agent-browser.mjs";
const NAMES_THE_PROGRAM = /(["'`])agent-browser(?:\.(?:exe|cmd|ps1))?\1/;

it("starts agent-browser only through its helper", () => {
  const naming = sourceFiles(REPO, {
    under: ["scripts"],
    match: (file) => file.endsWith(".mjs"),
  })
    .filter(({ text }) => NAMES_THE_PROGRAM.test(text))
    .map(({ file }) => file);

  expect(naming).toEqual([HELPER]);
});
