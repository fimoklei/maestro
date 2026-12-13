import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = import.meta.dirname;

const UNPINNED_YET: readonly string[] = [];

const copyModules = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((file) => file.split("\\").join("/"))
  .filter((file) => /-copy[^/]*\.ts$/.test(file) && !file.endsWith(".test.ts"))
  .sort();

const hasSiblingTest = (file: string) =>
  existsSync(join(SRC, file.replace(/\.ts$/, ".test.ts")));

const hasCatalogue = (file: string) =>
  existsSync(join(SRC, file.replace(/\.ts$/, ".copy.md")));

describe("copy test contract", () => {
  it("pins every copy module's sentences in a sibling test", () => {
    expect(
      copyModules.filter(
        (file) => !hasSiblingTest(file) && !UNPINNED_YET.includes(file),
      ),
    ).toEqual([]);
  });

  it("lists every copy module's texts in a catalogue beside it", () => {
    expect(copyModules.filter((file) => !hasCatalogue(file))).toEqual([]);
  });

  it("drops a module from the unpinned list once it has its test", () => {
    expect(
      UNPINNED_YET.filter(
        (file) => !copyModules.includes(file) || hasSiblingTest(file),
      ),
    ).toEqual([]);
  });
});
