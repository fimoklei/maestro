import { describe, expect, it } from "vitest";
import { classifyConnectInput as classifyOn } from "./connect-input";

const classifyConnectInput = (input: string) => classifyOn(input, "linux");

describe("classifyConnectInput", () => {
  it("routes an https GitHub url to the clone route, named by its repository", () => {
    expect(classifyConnectInput("https://github.com/acme/harness.git")).toEqual(
      {
        ok: true,
        kind: "url",
        url: "https://github.com/acme/harness.git",
        owner: "acme",
        repository: "harness",
      },
    );
  });

  it("routes the scp-like ssh form to the clone route", () => {
    expect(classifyConnectInput("git@github.com:acme/harness.git")).toEqual({
      ok: true,
      kind: "url",
      url: "git@github.com:acme/harness.git",
      owner: "acme",
      repository: "harness",
    });
  });

  it("trims the pasted url before reading it", () => {
    expect(classifyConnectInput("  https://github.com/o/r  ")).toEqual({
      ok: true,
      kind: "url",
      url: "https://github.com/o/r",
      owner: "o",
      repository: "r",
    });
  });

  it("routes an absolute local path to the existing path route", () => {
    expect(classifyConnectInput("/Users/me/harness")).toEqual({
      ok: true,
      kind: "path",
    });
  });

  it("routes a path containing an @ to the path route, not the clone route", () => {
    expect(classifyConnectInput("/Users/me@work/harness")).toEqual({
      ok: true,
      kind: "path",
    });
  });

  it("refuses a remote url that is not GitHub, before any network call", () => {
    expect(classifyConnectInput("https://gitlab.com/o/r.git")).toEqual({
      ok: false,
      error: "not-a-github-url",
    });
  });

  it("refuses a non-GitHub scp-like remote", () => {
    expect(classifyConnectInput("git@gitlab.com:o/r.git")).toEqual({
      ok: false,
      error: "not-a-github-url",
    });
  });

  it("refuses a transport apm's ref could never carry", () => {
    expect(classifyConnectInput("git://github.com/o/r.git")).toEqual({
      ok: false,
      error: "not-a-github-url",
    });
  });

  it("refuses a GitHub url that names no repository", () => {
    expect(classifyConnectInput("https://github.com/fimoklei")).toEqual({
      ok: false,
      error: "not-a-github-url",
    });
  });

  it("refuses a url carrying credentials rather than cloning with them", () => {
    expect(
      classifyConnectInput("https://user:token@github.com/fimoklei/harness"),
    ).toEqual({ ok: false, error: "url-carries-credentials" });
  });

  it("refuses a url carrying a bare username", () => {
    expect(classifyConnectInput("https://token@github.com/o/r")).toEqual({
      ok: false,
      error: "url-carries-credentials",
    });
  });

  it("keeps accepting the ssh user in the scp-like form", () => {
    expect(classifyConnectInput("git@github.com:o/r.git")).toEqual({
      ok: true,
      kind: "url",
      url: "git@github.com:o/r.git",
      owner: "o",
      repository: "r",
    });
  });

  it.each([
    "https://github.com/owner/..",
    "git@github.com:../repo",
    "git@github.com:./repo",
    "git@github.com:owner/..",
    "git@github.com:owner/...",
    "git@github.com:owner/.git.git",
    "git@github.com:owner\\..\\../repo",
    "git@github.com:owner/repo\\..\\..",
    "https://github.com/owner\\repo",
    "https://github.com/owner/repo%5c..",
    "git@github.com:C:/repo",
    "git@github.com:owner/repo name",
  ])("refuses %s, whose owner or repository is not a plain name", (url) => {
    expect(classifyConnectInput(url)).toEqual({
      ok: false,
      error: "not-a-github-url",
    });
  });

  it.each([
    ["https://github.com/octo-org_corp/.github", "octo-org_corp", ".github"],
    ["git@github.com:o/team.harness_2.git", "o", "team.harness_2"],
  ])("accepts the plain names in %s", (url, owner, repository) => {
    expect(classifyConnectInput(url)).toEqual({
      ok: true,
      kind: "url",
      url,
      owner,
      repository,
    });
  });

  describe.each([
    "https://github.com/acme/harness.",
    "https://github.com/acme/con",
    "https://github.com/acme/NUL.git",
    "https://github.com/acme/aux.harness",
    "git@github.com:acme/com1",
    "git@github.com:acme/LPT9.git",
    "https://github.com/prn/harness",
  ])("%s, a name Windows keeps for itself", (url) => {
    it("is refused on Windows", () => {
      expect(classifyOn(url, "win32")).toEqual({
        ok: false,
        error: "not-a-github-url",
      });
    });

    it.each(["darwin", "linux"] as const)("is accepted on %s", (platform) => {
      expect(classifyOn(url, platform)).toMatchObject({ ok: true, url });
    });
  });

  it.each([
    "https://github.com/acme/console",
    "https://github.com/acme/com10",
    "https://github.com/acme/harness.con",
    "https://github.com/acme/.github",
  ])("accepts %s on Windows", (url) => {
    expect(classifyOn(url, "win32")).toMatchObject({ ok: true, url });
  });

  it("classifies a long run of repeated '!@' in linear time", () => {
    const started = performance.now();
    const route = classifyConnectInput("!@".repeat(20_000));
    expect(performance.now() - started).toBeLessThan(200);
    expect(route).toEqual({ ok: true, kind: "path" });
  });
});
