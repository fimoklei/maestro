import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { sourceFileNames } from "./source-file-names";

const SRC_DIR = ["packages/web/src", "src"]
  .map((candidate) => resolve(process.cwd(), candidate))
  .find((candidate) => existsSync(candidate));

const FOCUS_OWNER = "ui/focus-origin.ts";
const TEST_SUPPORT = "test-utils.tsx";

const productFiles = (dir: string) =>
  sourceFileNames(dir).filter(
    (entry) =>
      /\.tsx?$/.test(entry) &&
      !/\.(test|stories)\.tsx?$/.test(entry) &&
      entry !== FOCUS_OWNER &&
      entry !== TEST_SUPPORT,
  );

it("moves focus in product code only through placeFocus", () => {
  if (SRC_DIR === undefined) throw new Error("web source tree not found");
  const files = productFiles(SRC_DIR);
  expect(files.length).toBeGreaterThan(0);

  const offenders = files.filter((entry) =>
    /\.focus\??\.?\(/.test(readFileSync(join(SRC_DIR, entry), "utf8")),
  );

  expect(offenders).toEqual([]);
});
