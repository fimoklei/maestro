import { afterEach, describe, expect, it, vi } from "vitest";
import type { RemoveCheckAnswer } from "../server-answer-test-helpers";
import { stubResponse } from "../test-utils";
import {
  readRemovePreflight,
  removePreflightQueryOptions,
} from "./use-remove-preflight";

const CLAUDE = { tool: "claude", path: "~/.claude/skills", detected: true };
const CODEX = { tool: "codex", path: "~/.agents/skills", detected: false };

describe("readRemovePreflight", () => {
  it("reads the per-folder answer of the global scope", () => {
    expect(
      readRemovePreflight({
        check: {
          scope: "global",
          tools: [
            { ...CLAUDE, warning: null },
            { ...CODEX, warning: "cannot-verify-local-edits" },
          ],
        },
        receipt: "r1",
      }),
    ).toStrictEqual({
      check: {
        scope: "global",
        tools: [
          { ...CLAUDE, warning: null },
          { ...CODEX, warning: "cannot-verify-local-edits" },
        ],
      },
      receipt: "r1",
    });
  });

  it("keeps which folder is a former Claude Code folder", () => {
    const FORMER = {
      ...CLAUDE,
      path: "~/.claude-work/skills",
      detected: false,
      former: true,
    };
    expect(
      readRemovePreflight({
        check: { scope: "global", tools: [{ ...FORMER, warning: null }] },
        receipt: "r1",
      }),
    ).toStrictEqual({
      check: { scope: "global", tools: [{ ...FORMER, warning: null }] },
      receipt: "r1",
    });
  });

  describe("fails closed on a body this build cannot read", () => {
    it.each([
      [
        "a warning it doesn't know",
        { check: { scope: "repo", warning: "copy-on-fire" } },
      ],
      [
        "a per-tool row with a warning it doesn't know",
        {
          check: {
            scope: "global",
            tools: [
              { tool: "claude", warning: null },
              { tool: "codex", warning: "copy-on-fire" },
            ],
          },
        },
      ],
      [
        "a warning named like a built-in property",
        { check: { scope: "repo", warning: "toString" } },
      ],
      ["a repo answer with no warning", { check: { scope: "repo" } }],
      [
        "a per-tool row with no warning",
        { check: { scope: "global", tools: [{ tool: "claude" }] } },
      ],
      [
        "a per-tool row with no tool, dropping every row",
        {
          check: {
            scope: "global",
            tools: [{ tool: "claude", warning: null }, { warning: null }],
          },
        },
      ],
      [
        "a folder row with no path",
        {
          check: {
            scope: "global",
            tools: [{ tool: "claude", detected: true, warning: null }],
          },
        },
      ],
      [
        "a folder row that doesn't say whether its tool is detected",
        {
          check: {
            scope: "global",
            tools: [
              { tool: "claude", path: "~/.claude/skills", warning: null },
            ],
          },
        },
      ],
      ["an answer with no check in it", { receipt: "r1" }],
      ["a scope it has never heard of", { check: { scope: "per-machine" } }],
      [
        "a global answer carrying no tool list",
        { check: { scope: "global", tools: null } },
      ],
      [
        "a receipt that isn't a string",
        { check: { scope: "repo", warning: null }, receipt: 7 },
      ],
      ["a body that isn't an object", null],
      ["a string body", "nope"],
    ])("%s", (_case, body) => {
      expect(readRemovePreflight(body)).toBeNull();
    });
  });
});

describe("the remove preflight query", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const fetchPreflight = (answer: RemoveCheckAnswer) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => stubResponse(answer)),
    );
    return removePreflightQueryOptions("tdd", {
      kind: "repo",
      repoPath: "/Users/me/app",
    }).queryFn();
  };

  it("fails on a 200 this build cannot read, so the check reads as not run", async () => {
    await expect(
      fetchPreflight({
        brokenBody: { check: { scope: "repo", warning: "copy-on-fire" } },
        status: 200,
      }),
    ).rejects.toThrow();
  });

  it("returns the answer it read", async () => {
    await expect(
      fetchPreflight({
        body: {
          check: { scope: "repo", warning: "cannot-verify-local-edits" },
          receipt: "r1",
        },
      }),
    ).resolves.toEqual({
      check: { scope: "repo", warning: "cannot-verify-local-edits" },
      receipt: "r1",
    });
  });
});
