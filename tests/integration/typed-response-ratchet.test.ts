import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BASELINE,
  checkRatchet,
  untypedResponses,
} from "../../scripts/typed-response-ratchet.mjs";

const ratchet = resolve(
  import.meta.dirname,
  "../../scripts/typed-response-ratchet.mjs",
);

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-typed-response-ratchet-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function plant(path: string, content: string): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function baseline(counts: Record<string, number>): void {
  plant(BASELINE, `${JSON.stringify(counts, null, 2)}\n`);
}

function run(...args: string[]) {
  return spawnSync(process.execPath, [ratchet, root, ...args], {
    encoding: "utf8",
  });
}

const FILE = "packages/web/src/a.test.tsx";

describe("typed response ratchet", () => {
  it.each([
    ["an object literal", "jsonResponse({ repos: [] });", 1],
    [
      "a multi-line literal",
      "jsonResponse({\n  a: 1,\n  b: { c: 2 },\n}, 201);",
      1,
    ],
    [
      "a literal typed with satisfies",
      "jsonResponse({ repos: [] } satisfies Registry);",
      0,
    ],
    ["a named fixture", "jsonResponse(RELEASED);", 0],
    ["an array", "jsonResponse([]);", 0],
  ])("counts the untyped responses in %s", (_kind, call, expected) => {
    expect(untypedResponses(FILE, call)).toBe(expected);
  });

  it("passes a tree that matches its baseline", () => {
    plant(FILE, "jsonResponse({ a: 1 });\n");
    baseline({ [FILE]: 1 });

    expect(checkRatchet(root)).toEqual([]);
  });

  it("fails a new untyped response in a file with no baseline entry", () => {
    plant(FILE, "jsonResponse({ a: 1 });\n");
    baseline({});

    expect(checkRatchet(root)).toEqual([
      `${FILE}: 1 untyped responses, baseline 0`,
    ]);
  });

  it("fails a baseline that is higher than the file, so a drop is locked in", () => {
    plant(FILE, "jsonResponse({ a: 1 } satisfies A);\n");
    baseline({ [FILE]: 2 });

    expect(checkRatchet(root)).toEqual([
      `${FILE}: 0 untyped responses, baseline 2 (stale)`,
    ]);
  });

  it("exits 1 and prints each offender", () => {
    plant(FILE, "jsonResponse({ a: 1 });\n");
    baseline({});

    const result = run();

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`${FILE}: 1 untyped responses`);
  });

  it("--update lowers the baseline and refuses to raise it", () => {
    plant(FILE, "jsonResponse({ a: 1 });\n");
    baseline({ [FILE]: 3 });

    expect(run("--update").status).toBe(0);
    expect(JSON.parse(readFileSync(join(root, BASELINE), "utf8"))).toEqual({
      [FILE]: 1,
    });

    plant(FILE, "jsonResponse({ a: 1 });\njsonResponse({ b: 2 });\n");
    expect(run("--update").status).toBe(1);
    expect(JSON.parse(readFileSync(join(root, BASELINE), "utf8"))).toEqual({
      [FILE]: 1,
    });
  });
});
