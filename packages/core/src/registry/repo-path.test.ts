import { describe, expect, it } from "vitest";
import { normalizeRepoPathInput } from "./repo-path";

describe("normalizeRepoPathInput", () => {
  it("trims surrounding whitespace and keeps an absolute path", () => {
    expect(normalizeRepoPathInput("  /Users/me/project  ", "linux")).toEqual({
      ok: true,
      path: "/Users/me/project",
    });
  });

  it("rejects an empty or whitespace-only path as missing", () => {
    expect(normalizeRepoPathInput("   ", "linux")).toEqual({
      ok: false,
      error: "missing",
    });
  });

  it("rejects a relative path", () => {
    expect(normalizeRepoPathInput("./project", "linux")).toEqual({
      ok: false,
      error: "relative",
    });
  });

  it.each([
    ["C:\\Users\\me\\project", "C:/Users/me/project"],
    ["  c:/Users/me/project/  ", "C:/Users/me/project"],
    ["\\\\server\\share\\project", "//server/share/project"],
  ])("reads the Windows path %s as %s", (input, path) => {
    expect(normalizeRepoPathInput(input, "win32")).toEqual({ ok: true, path });
  });

  it("rejects a path relative to a drive's current folder", () => {
    expect(normalizeRepoPathInput("C:project", "win32")).toEqual({
      ok: false,
      error: "relative",
    });
  });
});
