import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BASELINE,
  checkRatchet,
  untypedResponses,
} from "../../scripts/typed-response-ratchet.mjs";
import { makeSourceTree, plantIn } from "../helpers/source-tree";

const ratchet = resolve(
  import.meta.dirname,
  "../../scripts/typed-response-ratchet.mjs",
);

let root: string;

beforeEach(() => {
  root = makeSourceTree("typed-response-ratchet");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const plant = (path: string, content: string) => plantIn(root, path, content);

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
    [
      "a variable that holds a literal",
      "const body = { repos: [] };\njsonResponse(body);",
      1,
    ],
    [
      "a variable typed with satisfies",
      "const body = { repos: [] } satisfies Registry;\njsonResponse(body);",
      0,
    ],
    [
      "a variable with a type annotation",
      "const body: Registry = { repos: [] };\njsonResponse(body);",
      0,
    ],
    [
      "a variable frozen with as const",
      "const body = { repos: [] } as const;\njsonResponse(body);",
      1,
    ],
    [
      "the nearest variable of that name",
      "const body = { a: 1 };\nconst stub = () => {\n  const body = { a: 1 } satisfies A;\n  return jsonResponse(body);\n};",
      0,
    ],
    [
      "a column of a test table",
      'it.each([\n  { failure: { error: "a" }, status: 422 },\n  { failure: { error: "b" }, status: 409 },\n])("x", async ({ failure, status }) => {\n  stub(() => jsonResponse(failure, status));\n});',
      1,
    ],
    [
      "a renamed column of a test table",
      'it.each([{ failure: { error: "a" } }])("x", ({ failure: body }) => {\n  jsonResponse(body);\n});',
      1,
    ],
    [
      "a typed column of a test table",
      'it.each([{ failure: { error: "a" } satisfies Refusal }])("x", ({ failure }) => {\n  jsonResponse(failure);\n});',
      0,
    ],
    [
      "a column of a typed test table",
      'it.each([{ failure: { error: "a" } }] satisfies Row[])("x", ({ failure }) => {\n  jsonResponse(failure);\n});',
      0,
    ],
    [
      "a body written into stubResponse",
      'stubResponse({ body: { error: "stagged" }, status: 409 });',
      1,
    ],
    [
      "a body variable handed to stubResponse",
      'const body = { error: "stagged" };\nstubResponse({ body, status: 409 });',
      1,
    ],
    [
      "a stubResponse answer frozen with as const",
      "stubResponse({ body: { repos: [] } } as const);",
      1,
    ],
    [
      "a stubResponse body typed with satisfies",
      "stubResponse({ body: { repos: [] } satisfies Registry });",
      0,
    ],
    [
      "a stubResponse answer typed with satisfies",
      "stubResponse({ body: { repos: [] } } satisfies RegistryAnswer);",
      0,
    ],
    [
      "a broken answer handed to stubResponse",
      "stubResponse({ brokenBody: { repos: 7 }, status: 200 });",
      0,
    ],
    ["a named answer handed to stubResponse", "stubResponse(answer);", 0],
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
