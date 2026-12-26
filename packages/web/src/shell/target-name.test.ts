import { describe, expect, it } from "vitest";
import { harnessInitial, harnessName, repoTargetName } from "./target-name";

describe("the short name and the Harness mark", () => {
  it.each([
    ["C:/Users/me/harness", "…/me/harness", "H"],
    ["//server/share/team/harness", "…/team/harness", "H"],
    ["/Users/me/harness", "…/me/harness", "H"],
  ])("come from the folder name of %s", (path, name, initial) => {
    expect(harnessName(path)).toBe(name);
    expect(repoTargetName(path, [path])).toBe(name);
    expect(harnessInitial(path)).toBe(initial);
  });
});
