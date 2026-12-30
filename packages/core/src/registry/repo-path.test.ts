import { describe, expect, it } from "vitest";
import { InMemoryFileSystem } from "./file-system.fake";
import { validateRepoPath } from "./repo-path";

const validate = (input: string, folder: string, platform: NodeJS.Platform) =>
  validateRepoPath(
    input,
    new InMemoryFileSystem({ directories: { [folder]: folder } }),
    platform,
  );

describe("validateRepoPath on typed input", () => {
  it.each<[string, string, NodeJS.Platform]>([
    ["  /Users/me/project  ", "/Users/me/project", "linux"],
    ["C:\\Users\\me\\project", "C:/Users/me/project", "win32"],
    ["  c:/Users/me/project/  ", "C:/Users/me/project", "win32"],
    ["\\\\server\\share\\project", "//server/share/project", "win32"],
  ])("reads %j as %s", async (input, path, platform) => {
    expect(await validate(input, path, platform)).toEqual({ ok: true, path });
  });

  it.each<[string, "missing" | "relative", NodeJS.Platform]>([
    ["   ", "missing", "linux"],
    ["./project", "relative", "linux"],
    ["C:project", "relative", "win32"],
  ])("rejects %j as %s", async (input, error, platform) => {
    expect(await validate(input, "/Users/me/project", platform)).toEqual({
      ok: false,
      error,
    });
  });
});
