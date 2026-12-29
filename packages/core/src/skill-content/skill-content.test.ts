import { describe, expect, it } from "vitest";
import { sha } from "../deploy/fixture-harness.fake";
import {
  compareSkillTrees,
  equalsWorkingSkill,
  fileContent,
  fileCount,
  isSkillContent,
  type SkillTree,
  skillFiles,
  skillTree,
  storedAs,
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

const stored = (files: Record<string, string>) =>
  tree(
    Object.fromEntries(
      Object.entries(files).map(([path, text]) => [path, sha(text)]),
    ),
  );

const onDisk = (files: Record<string, string>) =>
  skillFiles(
    Object.entries(files).map(([path, text]) => [
      path,
      fileContent(Buffer.from(text)),
    ]),
  );

describe("storedAs", () => {
  it.each<[string, string, string, boolean]>([
    ["the same bytes", "One.\nTwo.\n", "One.\nTwo.\n", true],
    [
      "a copy in CRLF of text stored in LF",
      "One.\nTwo.\n",
      "One.\r\nTwo.\r\n",
      true,
    ],
    ["a copy that mixes CRLF and LF", "One.\nTwo.\n", "One.\r\nTwo.\n", true],
    ["the same CRLF on both sides", "One.\r\n", "One.\r\n", true],
    ["a copy in LF of text stored in CRLF", "One.\r\n", "One.\n", false],
    ["changed text in CRLF", "One.\n", "Two.\r\n", false],
    ["CRLF in a file with a NUL byte", "\0One.\n", "\0One.\r\n", false],
  ])("judges %s", (_, held, copy, equal) => {
    expect(
      storedAs(stored({ "SKILL.md": held }), onDisk({ "SKILL.md": copy })),
    ).toBe(equal);
  });

  it("reads a file on one side only as a difference, either way round", () => {
    const one = { "SKILL.md": "One.\n" };
    const two = { ...one, "extra.md": "Two.\n" };
    expect(storedAs(stored(one), onDisk(two))).toBe(false);
    expect(storedAs(stored(two), onDisk(one))).toBe(false);
  });

  it("leaves operating-system files in the copy out", () => {
    expect(
      storedAs(
        stored({ "SKILL.md": "One.\n" }),
        onDisk({ "SKILL.md": "One.\r\n", ".DS_Store": "junk" }),
      ),
    ).toBe(true);
  });
});

describe("equalsWorkingSkill", () => {
  const inLf = { "SKILL.md": "One.\n" };
  const inCrlf = { "SKILL.md": "One.\r\n" };
  const unreadable = async (): Promise<SkillTree | null> => {
    throw new Error("git failed");
  };

  it("needs no stored form for a copy with the clone's own bytes", async () => {
    await expect(
      equalsWorkingSkill(onDisk(inCrlf), onDisk(inCrlf), unreadable),
    ).resolves.toBe(true);
  });

  it("lets the stored form decide where the bytes differ", async () => {
    await expect(
      equalsWorkingSkill(onDisk(inCrlf), onDisk(inLf), async () =>
        stored(inLf),
      ),
    ).resolves.toBe(true);
    await expect(
      equalsWorkingSkill(onDisk(inLf), onDisk(inCrlf), async () =>
        stored(inCrlf),
      ),
    ).resolves.toBe(false);
  });

  it("takes a file with the clone's own bytes as equal, however git stores it", async () => {
    await expect(
      equalsWorkingSkill(
        onDisk({ ...inCrlf, "logo.png": "\0image" }),
        onDisk({ ...inLf, "logo.png": "\0image" }),
        async () => stored({ ...inLf, "logo.png": "pointer" }),
      ),
    ).resolves.toBe(true);
  });

  it.each<[string, string, boolean]>([
    ["only in CRLF", "Mine.\r\n", true],
    ["in its text", "Yours.\n", false],
  ])(
    "compares a file git does not store by its text, here different %s",
    async (_, inClone, equal) => {
      await expect(
        equalsWorkingSkill(
          onDisk({ ...inLf, "notes.log": "Mine.\n" }),
          onDisk({ ...inLf, "notes.log": inClone }),
          async () => stored(inLf),
        ),
      ).resolves.toBe(equal);
    },
  );

  it("counts a file git stores and the copy lacks as a difference", async () => {
    await expect(
      equalsWorkingSkill(
        onDisk(inLf),
        onDisk({ ...inLf, "steps.md": "Two.\n" }),
        async () => stored({ ...inLf, "steps.md": "Two.\n" }),
      ),
    ).resolves.toBe(false);
  });

  it("counts a file only the copy has as a difference", async () => {
    await expect(
      equalsWorkingSkill(
        onDisk({ ...inLf, "steps.md": "Two.\n" }),
        onDisk(inLf),
        async () => stored(inLf),
      ),
    ).resolves.toBe(false);
  });

  it.each<[string, () => Promise<SkillTree | null>]>([
    ["fails to read", unreadable],
    ["is absent", async () => null],
  ])("counts a stored form that %s as a difference", async (_, readStored) => {
    await expect(
      equalsWorkingSkill(onDisk(inCrlf), onDisk(inLf), readStored),
    ).resolves.toBe(false);
  });
});
