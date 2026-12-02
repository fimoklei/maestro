import { describe, expect, it } from "vitest";
import {
  compareSkillTrees,
  fileCount,
  isSkillContent,
  skillTree,
} from "./skill-content";

const tree = (files: Record<string, string>) =>
  skillTree(Object.entries(files));

describe("isSkillContent", () => {
  it.each([
    "SKILL.md",
    "steps/one.md",
    "scripts/tool.py",
    ".hidden/notes.md",
    "pyc.md",
  ])("keeps %s", (path) => {
    expect(isSkillContent(path)).toBe(true);
  });

  it.each([
    ".DS_Store",
    "steps/.DS_Store",
    "._SKILL.md",
    "Thumbs.db",
    "steps/desktop.ini",
    ".git",
    ".git/config",
    "scripts/__pycache__/tool.cpython-314.pyc",
    "scripts/__pycache__/notes.txt",
    "scripts/tool.pyc",
    "scripts/tool.pyo",
    ".apm-pin",
    "nested/.apm-pin",
  ])("drops %s", (path) => {
    expect(isSkillContent(path)).toBe(false);
  });
});

describe("compareSkillTrees", () => {
  it("reads two trees with the same files and hashes as the same", () => {
    const files = { "SKILL.md": "sha256:a", "steps/one.md": "sha256:b" };
    expect(compareSkillTrees(tree(files), tree({ ...files }))).toBe("same");
  });

  it("reads an edited file as a difference", () => {
    expect(
      compareSkillTrees(
        tree({ "SKILL.md": "sha256:a" }),
        tree({ "SKILL.md": "sha256:b" }),
      ),
    ).toBe("differs");
  });

  it("reads a file on one side only as a difference, either way round", () => {
    const one = tree({ "SKILL.md": "sha256:a" });
    const two = tree({ "SKILL.md": "sha256:a", "extra.md": "sha256:x" });
    expect(compareSkillTrees(one, two)).toBe("differs");
    expect(compareSkillTrees(two, one)).toBe("differs");
  });

  it("reads a release that tracks Python bytecode as the same as a copy apm deployed from it", () => {
    const released = tree({
      "SKILL.md": "sha256:a",
      "scripts/tool.py": "sha256:py",
      "scripts/__pycache__/tool.cpython-314.pyc": "sha256:pyc",
      "scripts/tool.pyo": "sha256:pyo",
    });
    const deployed = tree({
      "SKILL.md": "sha256:a",
      "scripts/tool.py": "sha256:py",
    });
    expect(compareSkillTrees(released, deployed)).toBe("same");
  });

  it("reads a copy beside operating-system files as the same as one without", () => {
    const copy = tree({
      "SKILL.md": "sha256:a",
      ".DS_Store": "sha256:ds",
      "._SKILL.md": "sha256:fork",
      "steps/Thumbs.db": "sha256:thumbs",
      "desktop.ini": "sha256:ini",
      ".apm-pin": "sha256:pin",
    });
    expect(compareSkillTrees(tree({ "SKILL.md": "sha256:a" }), copy)).toBe(
      "same",
    );
  });

  it("takes only a tree the rule built", () => {
    const files = { "SKILL.md": "sha256:a" };
    // @ts-expect-error an unfiltered hash map is not a skill tree
    expect(() => compareSkillTrees(files, tree(files))).toThrow(TypeError);
    // @ts-expect-error an unfiltered hash map is not a skill tree
    expect(() => compareSkillTrees(tree(files), files)).toThrow(TypeError);
  });
});

describe("fileCount", () => {
  it("counts only skill content", () => {
    expect(
      fileCount(
        tree({
          "SKILL.md": "sha256:a",
          "steps/one.md": "sha256:b",
          ".DS_Store": "sha256:ds",
        }),
      ),
    ).toBe(2);
  });

  it("counts a folder holding only non-content files as empty", () => {
    expect(fileCount(tree({ ".DS_Store": "sha256:ds" }))).toBe(0);
  });
});
