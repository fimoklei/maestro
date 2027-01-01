import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sourceFileNames } from "./source-file-names";

const SRC = import.meta.dirname;

const copyModules = sourceFileNames(SRC)
  .filter((file) => /-copy[^/]*\.ts$/.test(file) && !file.endsWith(".test.ts"))
  .sort();

const hasSiblingTest = (file: string) =>
  existsSync(join(SRC, file.replace(/\.ts$/, ".test.ts")));

const hasCatalogue = (file: string) =>
  existsSync(join(SRC, file.replace(/\.ts$/, ".copy.md")));

describe("copy test contract", () => {
  it("pins every copy module's sentences in a sibling test", () => {
    expect(copyModules.filter((file) => !hasSiblingTest(file))).toEqual([]);
  });

  it("lists every copy module's texts in a catalogue beside it", () => {
    expect(copyModules.filter((file) => !hasCatalogue(file))).toEqual([]);
  });
});
