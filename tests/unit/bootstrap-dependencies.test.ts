import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const IMPORT = /^\s*import\s[^"']*["']([^"']+)["']/gm;

function packagesImportedFrom(
  entry: string,
  seen = new Set<string>(),
): string[] {
  if (seen.has(entry)) return [];
  seen.add(entry);
  const specifiers = [...readFileSync(entry, "utf8").matchAll(IMPORT)].map(
    ([, specifier]) => specifier as string,
  );
  return specifiers.flatMap((specifier) =>
    specifier.startsWith(".")
      ? packagesImportedFrom(resolve(dirname(entry), specifier), seen)
      : [specifier],
  );
}

describe("bootstrap before pnpm install", () => {
  it("imports only Node built-ins, so it runs on a fresh clone", () => {
    const outside = packagesImportedFrom(
      join(process.cwd(), "scripts/bootstrap.mjs"),
    ).filter((specifier) => !specifier.startsWith("node:"));
    expect(outside).toEqual([]);
  });
});
