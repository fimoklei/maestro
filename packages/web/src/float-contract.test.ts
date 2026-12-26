import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_DIR = ["packages/web/src", "src"]
  .map((candidate) => resolve(process.cwd(), candidate))
  .find((candidate) => existsSync(candidate));

const FLOAT_PACKAGES =
  /^@radix-ui\/react-(tooltip|hover-card|popover|dropdown-menu|select)$/;
const RADIX_FLOAT_WRAPPER = "data-radix-popper-content-wrapper";
const TEST_SUPPORT = "test-utils.tsx";

const sources = (pick: (entry: string) => boolean) => {
  if (SRC_DIR === undefined) throw new Error("web source tree not found");
  const dir = SRC_DIR;
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((entry) => entry.split("\\").join("/"))
    .filter(pick)
    .map((entry) => ({
      entry,
      source: readFileSync(join(dir, entry), "utf8"),
    }));
};

const isProduct = (entry: string) =>
  /\.tsx$/.test(entry) && !/\.(test|stories)\.tsx$/.test(entry);
const isTest = (entry: string) => /\.test\.tsx?$/.test(entry);

function floatContentTags(source: string): string[] {
  const aliases = [
    ...source.matchAll(/import \* as (\w+) from "([^"]+)"/g),
  ].flatMap(([, alias, from]) =>
    alias !== undefined && from !== undefined && FLOAT_PACKAGES.test(from)
      ? [alias]
      : [],
  );
  return aliases.flatMap((alias) =>
    [
      ...source.matchAll(
        new RegExp(`<${alias}\\.Content\\b[\\s\\S]*?\\n\\s*>`, "g"),
      ),
    ].map(([tag]) => tag),
  );
}

describe("anchored floats", () => {
  it("open below their control", () => {
    const floats = sources(isProduct).flatMap(({ entry, source }) =>
      floatContentTags(source).map((tag) => ({ entry, tag })),
    );
    expect(floats.length).toBeGreaterThan(0);

    const offenders = floats
      .filter(
        ({ tag }) => !/\bside=(?:"bottom"|\{\w+ \?\? "bottom"\})/.test(tag),
      )
      .map(({ entry }) => entry);

    expect(offenders).toEqual([]);
  });

  it("reach tests through the test-utils helpers", () => {
    const offenders = sources(isTest)
      .filter(({ source }) => source.includes(RADIX_FLOAT_WRAPPER))
      .map(({ entry }) => entry)
      .filter(
        (entry) => entry !== TEST_SUPPORT && entry !== "float-contract.test.ts",
      );

    expect(offenders).toEqual([]);
  });
});
