import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  EDIT,
  type Files,
  git,
  IMAGE,
  inCrlf,
  MAIN,
  manifest,
  ONE_LINE,
  RELEASE,
  STEPS,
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
    lockfile,
    deployToRepo,
    offeredForImport,
    importLocalEdits,
    importSkills,
    changedLines,
    repoState,
  } = harness;

  describe("the import of a copy in CRLF", () => {
    beforeEach(() => {
      harness.autocrlf = "false";
    });

    it("changes only the edited line through Import local edits", async () => {
      await releaseThenEdit(RELEASE, MAIN);
      await deployToRepo(RELEASE, inCrlf(EDIT));

      expect(await importLocalEdits()).toEqual([
        { name: "tdd", refusal: null },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
      expect(await readFile(join(skillIn(harness.clone), "logo.png"))).toEqual(
        IMAGE,
      );
      expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
      expect(await offeredForImport()).toEqual([]);
    });

    it("changes only the edited line through Import skills", async () => {
      await releaseThenEdit(RELEASE, MAIN);

      expect(await importSkills(inCrlf(EDIT))).toMatchObject([
        { name: "tdd", refusal: null, replaces: true },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
    });

    it("stores a new skill in LF", async () => {
      await releaseThenEdit(RELEASE, MAIN);
      const added = { "SKILL.md": manifest("review", "Read."), "a.md": STEPS };

      expect(
        await importSkills({ ...inCrlf(added), "logo.png": IMAGE }, "review"),
      ).toMatchObject([{ name: "review", refusal: null, replaces: false }]);
      const landed = skillIn(harness.clone, "review");
      expect(await readFile(join(landed, "SKILL.md"), "utf8")).toBe(
        added["SKILL.md"],
      );
      expect(await readFile(join(landed, "a.md"), "utf8")).toBe(STEPS);
      expect(await readFile(join(landed, "logo.png"))).toEqual(IMAGE);
    });

    it("leaves no edit behind where it adds a file git ignores", async () => {
      await writeFiles(harness.source, { ".gitignore": "*.log\n" });
      await releaseThenEdit(RELEASE, MAIN);
      await deployToRepo(RELEASE, inCrlf({ ...EDIT, "notes.log": "Mine.\n" }));

      expect(await importLocalEdits()).toEqual([
        { name: "tdd", refusal: null },
      ]);
      expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
      expect(await offeredForImport()).toEqual([]);
    });

    it("changes only the edited line in a clone that names no default branch", async () => {
      await releaseThenEdit(RELEASE, MAIN);
      await git(harness.clone, "remote", "set-head", "origin", "--delete");

      expect(await importSkills(inCrlf(EDIT))).toMatchObject([
        { name: "tdd", refusal: null, replaces: true },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
    });

    it("changes only the edited line where the Harness skill contains a link", async () => {
      await writeFiles(harness.source, { ".gitignore": "linked\n" });
      await releaseThenEdit(RELEASE, MAIN);
      await mkdir(join(harness.base, "elsewhere"));
      await symlink(
        join(harness.base, "elsewhere"),
        join(skillIn(harness.clone), "linked"),
        "junction",
      );

      expect(await importSkills(inCrlf(EDIT))).toMatchObject([
        { name: "tdd", refusal: null, replaces: true },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
    });

    it("changes only the edited line of a file git stores with CRLF", async () => {
      await releaseThenEdit(RELEASE, {
        ...MAIN,
        "steps.md": "One.\r\nTwo.\r\n",
      });
      await deployToRepo(RELEASE, inCrlf(EDIT));

      expect(await importLocalEdits()).toEqual([
        { name: "tdd", refusal: null },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
      expect(
        await git(harness.clone, "show", ":.apm/skills/tdd/steps.md"),
      ).toBe("One.\r\nThree.\r\n");
    });
  });

  describe("two tools with a copy each", () => {
    const CLAUDE = expect.stringMatching(/(^|\/)\.claude\/skills\/tdd$/);
    const AGENTS = expect.stringMatching(/(^|\/)\.agents\/skills\/tdd$/);

    const deployTwo = async (claude: Files, agents: Files) => {
      await writeFiles(join(harness.repo, ".claude", "skills", "tdd"), claude);
      await writeFiles(join(harness.repo, ".agents", "skills", "tdd"), agents);
      await writeFile(
        join(harness.repo, "apm.lock.yaml"),
        lockfile(RELEASE, [".claude", ".agents"]),
      );
    };

    it.each<[string, "true" | "false", Files, Files]>([
      ["LF and CRLF beside a clone in LF", "false", EDIT, inCrlf(EDIT)],
      ["CRLF and LF beside a clone in LF", "false", inCrlf(EDIT), EDIT],
      ["LF and CRLF beside a clone in CRLF", "true", EDIT, inCrlf(EDIT)],
    ])(
      "imports the same edit in %s without a folder question",
      async (_, cloned, claude, agents) => {
        harness.autocrlf = cloned;
        await releaseThenEdit(RELEASE, MAIN);
        await deployTwo(claude, agents);

        expect(await offeredForImport()).toEqual([
          { name: "tdd", refusal: null, undoesNewerSince: "v1.0.0" },
        ]);
        expect(await importLocalEdits()).toEqual([
          { name: "tdd", refusal: null },
        ]);
        expect(await changedLines()).toEqual(ONE_LINE);
        expect(await repoState()).toEqual([["tdd", "edits-in-harness"]]);
        expect(await offeredForImport()).toEqual([]);
      },
    );

    it("asks for no folder between copies that differ only in the name Import writes", async () => {
      harness.autocrlf = "false";
      await releaseThenEdit(RELEASE, MAIN);
      await deployTwo(EDIT, {
        ...EDIT,
        "SKILL.md": manifest("other", "Red, green."),
      });

      expect(await importLocalEdits()).toEqual([
        { name: "tdd", refusal: null },
      ]);
      expect(await changedLines()).toEqual(ONE_LINE);
    });

    it.each<[string, Files, Files, Files]>([
      [
        "in LF and CRLF of a file git stores with CRLF",
        { ...MAIN, "steps.md": "One.\r\nTwo.\r\n" },
        EDIT,
        inCrlf(EDIT),
      ],
      [
        "with different text",
        MAIN,
        EDIT,
        inCrlf({ ...EDIT, "steps.md": "One.\nFour.\n" }),
      ],
    ])(
      "asks for a folder between copies %s",
      async (_, stored, claude, agents) => {
        harness.autocrlf = "false";
        await releaseThenEdit(RELEASE, stored);
        await deployTwo(claude, agents);

        expect(await offeredForImport()).toMatchObject([
          { name: "tdd", refusal: null, folders: [CLAUDE, AGENTS] },
        ]);
      },
    );
  });
});
