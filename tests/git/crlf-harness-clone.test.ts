import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type Files,
  git,
  IMAGE,
  inCrlf,
  inCrlfButTheLastLine,
  MAIN,
  manifest,
  RELEASE,
  useCrlfHarness,
  writeFiles,
} from "../helpers/crlf-harness";

describe("a Harness clone and copies in CRLF or LF", {
  timeout: 60_000,
}, () => {
  const harness = useCrlfHarness();
  const {
    skillIn,
    releaseThenEdit,
    releaseThenEditToMain,
    deployToRepo,
    deployToGlobal,
    makeApp,
    post,
    offeredForImport,
    readCopy,
    repoState,
    importVerdict,
  } = harness;

  it("contains CRLF text and an unchanged binary file with core.autocrlf=true", async () => {
    await releaseThenEditToMain();

    expect(
      await readFile(join(skillIn(harness.clone), "steps.md"), "utf8"),
    ).toBe("One.\r\nTwo.\r\n");
    expect(await readFile(join(skillIn(harness.clone), "logo.png"))).toEqual(
      IMAGE,
    );
  });

  it("offers no import of a copy equal to main", async () => {
    await releaseThenEditToMain();
    await deployToRepo(RELEASE, MAIN);

    expect(await offeredForImport()).toEqual([]);
  });

  it("reads a Repository's copy equal to main as edits in the Harness", async () => {
    await releaseThenEditToMain();
    await deployToRepo(RELEASE, MAIN);

    expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
  });

  it("reads a Global copy equal to main as edits in the Harness", async () => {
    await releaseThenEditToMain();
    await deployToGlobal(RELEASE, MAIN);

    expect(await readCopy("/api/deploy-state/global")).toEqual([
      ["tdd", "edits-in-harness"],
    ]);
  });

  it("finds nothing to carry back in a folder equal to main", async () => {
    await releaseThenEditToMain();

    expect(await importVerdict(MAIN)).toEqual(["nothing-to-carry-back"]);
  });

  it.each<[string, Files]>([
    ["text", { "steps.md": "One.\nThree.\n" }],
    [
      "CRLF bytes in a binary file",
      { "logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 10, 26, 10, 0, 10]) },
    ],
  ])("offers a copy with changed %s", async (_, change) => {
    await releaseThenEditToMain();
    await deployToRepo(RELEASE, { ...MAIN, ...change });

    expect(await repoState()).toEqual([["tdd", "local-edits"]]);
    expect(await offeredForImport()).toMatchObject([
      { name: "tdd", refusal: null },
    ]);
    expect(await importVerdict({ ...MAIN, ...change })).toEqual([null]);
  });

  it("offers a copy with one changed byte in a binary file", async () => {
    await releaseThenEditToMain();
    const image = Buffer.from(IMAGE);
    image[0] = 0x90;
    await deployToRepo(RELEASE, { ...MAIN, "logo.png": image });

    expect(await offeredForImport()).toMatchObject([
      { name: "tdd", refusal: null },
    ]);
    expect(await importVerdict({ ...MAIN, "logo.png": image })).toEqual([null]);
  });

  it.each(["steps.md", "SKILL.md"])(
    "finds nothing to carry back where %s is Latin-1 and equal to main",
    async (path) => {
      const latin1 = Buffer.from(
        `${manifest("tdd", "Red, green.")}Caf\xe9.\n`,
        "latin1",
      );
      await releaseThenEdit(RELEASE, { ...MAIN, [path]: latin1 });

      expect(await importVerdict({ ...MAIN, [path]: latin1 })).toEqual([
        "nothing-to-carry-back",
      ]);
    },
  );

  describe.each<[string, "true" | "false", (files: Files) => Files]>([
    ["a copy in CRLF beside a clone in LF", "false", inCrlf],
    [
      "a copy in CRLF with one line in LF beside a clone in CRLF",
      "true",
      inCrlfButTheLastLine,
    ],
  ])("%s", (_, cloned, written) => {
    beforeEach(async () => {
      harness.autocrlf = cloned;
      await releaseThenEdit(RELEASE, MAIN);
    });

    it("reads as edits in the Harness in a Repository", async () => {
      await deployToRepo(RELEASE, written(MAIN));

      expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
    });

    it("reads as edits in the Harness on Global", async () => {
      await deployToGlobal(RELEASE, written(MAIN));

      expect(await readCopy("/api/deploy-state/global")).toEqual([
        ["tdd", "edits-in-harness"],
      ]);
    });

    it("is not offered by Import local edits", async () => {
      await deployToRepo(RELEASE, written(MAIN));

      expect(await offeredForImport()).toEqual([]);
    });

    it("has nothing to carry back in Import skills", async () => {
      expect(await importVerdict(written(MAIN))).toEqual([
        "nothing-to-carry-back",
      ]);
    });

    it.each<[string, Files]>([
      ["text", { "steps.md": "One.\nThree.\n" }],
      [
        "bytes in a file with a NUL byte",
        {
          "logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 10, 26, 10, 0, 10]),
        },
      ],
    ])("is offered with changed %s", async (_, change) => {
      const edited = written({ ...MAIN, ...change });
      await deployToRepo(RELEASE, edited);

      expect(await repoState()).toEqual([["tdd", "local-edits"]]);
      expect(await offeredForImport()).toMatchObject([
        { name: "tdd", refusal: null },
      ]);
      expect(await importVerdict(edited)).toEqual([null]);
    });
  });

  it.each<[string, Files]>([
    ["with the same ignored file", { "notes.log": "Mine.\n" }],
    ["without the ignored file", {}],
  ])("finds no edit in a copy equal to main %s", async (_, beside) => {
    await writeFiles(harness.source, { ".gitignore": "*.log\n" });
    await releaseThenEdit(RELEASE, MAIN);
    await writeFiles(skillIn(harness.clone), { "notes.log": "Mine.\n" });
    const copy = { ...MAIN, ...beside };
    await deployToRepo(RELEASE, copy);

    expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
    expect(await offeredForImport()).toEqual([]);
    expect(await importVerdict(copy)).toEqual(["nothing-to-carry-back"]);
  });

  it("offers a copy with LF where git stores CRLF", async () => {
    const stored = { ...MAIN, "steps.md": "One.\r\nTwo.\r\n" };
    await releaseThenEdit(RELEASE, stored);
    await deployToRepo(RELEASE, MAIN);

    expect(await repoState()).toEqual([["tdd", "local-edits"]]);
    expect(await offeredForImport()).toMatchObject([
      { name: "tdd", refusal: null },
    ]);
    expect(await importVerdict(MAIN)).toEqual([null]);
  });

  it("imports a real edit without a change to the line endings git stores", async () => {
    await releaseThenEditToMain();
    const edited = { ...MAIN, "steps.md": "One.\nThree.\n" };
    await deployToRepo(RELEASE, edited);

    const imported = await post(
      await makeApp(),
      "/api/deploy/import-local-edits",
      {
        target: { kind: "repo", repoPath: harness.repo },
        names: ["tdd"],
        undo: ["tdd"],
        replace: [],
        selected: [],
      },
    );
    expect(await imported.json()).toEqual({
      outcomes: [{ name: "tdd", refusal: null }],
    });

    await git(harness.clone, "add", "-A");
    expect(await git(harness.clone, "diff", "--cached", "--numstat")).toBe(
      "1\t1\t.apm/skills/tdd/steps.md\n",
    );
    expect(await git(harness.clone, "show", ":.apm/skills/tdd/steps.md")).toBe(
      "One.\nThree.\n",
    );
    expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
  });
});
