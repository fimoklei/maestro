// The git questions apm cannot answer, against a real local inventory clone.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  HarnessFetchGate,
  HarnessGitAdapter,
  InventoryGitAdapter,
  ReleasedContentReader,
  skillTree,
} from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { preparedTree } from "../helpers/prepared-tree";

const run = promisify(execFile);

describe("InventoryGitAdapter", () => {
  let root: string;

  const git = (...args: string[]) => run("git", args, { cwd: root });

  const addSkill = async (name: string) => {
    await mkdir(join(root, ".apm", "skills", name), { recursive: true });
    await writeFile(
      join(root, ".apm", "skills", name, "SKILL.md"),
      `---\nname: ${name}\ndescription: A skill\n---\n`,
      "utf8",
    );
  };

  const prepare = preparedTree();

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "maestro-inventory-git-"));
    await prepare(root, async () => {
      await git("init");
      await git("config", "user.email", "test@example.com");
      await git("config", "user.name", "Test");
      await addSkill("tdd");
      await git("add", ".");
      await git("commit", "-m", "add tdd skill");
      await git("tag", "v0.1.0");
    });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  const adapter = () =>
    new InventoryGitAdapter({
      resolveRoot: async () => root,
      released: new ReleasedContentReader(),
      platform: process.platform,
    });

  it("finds a skill that is part of the tag's tree", async () => {
    await expect(adapter().skillExistsAtTag("v0.1.0", "tdd")).resolves.toBe(
      true,
    );
  });

  it("does not find a skill committed after the tag", async () => {
    await addSkill("fresh");
    await git("add", ".");
    await git("commit", "-m", "add fresh skill after the tag");

    await expect(adapter().skillExistsAtTag("v0.1.0", "fresh")).resolves.toBe(
      false,
    );
  });

  it("rejects when the tag does not exist locally, instead of guessing", async () => {
    // A stale clone must surface as an error, not "skill not published".
    await expect(adapter().skillExistsAtTag("v9.9.9", "tdd")).rejects.toThrow();
  });

  it("sees no divergence when the working tree matches the tag", async () => {
    await expect(adapter().skillDivergesFromTag("v0.1.0", "tdd")).resolves.toBe(
      false,
    );
  });

  it("sees no divergence when the checkout only lags a newer tag", async () => {
    await writeFile(
      join(root, ".apm", "skills", "tdd", "SKILL.md"),
      "---\nname: tdd\ndescription: Released later\n---\n",
      "utf8",
    );
    await git("commit", "-am", "edit tdd");
    await git("tag", "v0.2.0");
    await git("reset", "-q", "--hard", "v0.1.0");

    await expect(adapter().skillDivergesFromTag("v0.2.0", "tdd")).resolves.toBe(
      false,
    );
  });

  it("detects an edit on a checkout that lags a newer tag", async () => {
    await writeFile(
      join(root, ".apm", "skills", "tdd", "SKILL.md"),
      "---\nname: tdd\ndescription: Released later\n---\n",
      "utf8",
    );
    await git("commit", "-am", "edit tdd");
    await git("tag", "v0.2.0");
    await git("reset", "-q", "--hard", "v0.1.0");
    await writeFile(
      join(root, ".apm", "skills", "tdd", "SKILL.md"),
      "---\nname: tdd\ndescription: Edited locally\n---\n",
      "utf8",
    );

    await expect(adapter().skillDivergesFromTag("v0.2.0", "tdd")).resolves.toBe(
      true,
    );
  });

  it("detects a tracked file edited since the tag", async () => {
    await writeFile(
      join(root, ".apm", "skills", "tdd", "SKILL.md"),
      "---\nname: tdd\ndescription: Edited locally\n---\n",
      "utf8",
    );

    await expect(adapter().skillDivergesFromTag("v0.1.0", "tdd")).resolves.toBe(
      true,
    );
  });

  it("detects an untracked file added since the tag", async () => {
    // git diff alone misses untracked files.
    await writeFile(
      join(root, ".apm", "skills", "tdd", "extra.md"),
      "new reference\n",
      "utf8",
    );

    await expect(adapter().skillDivergesFromTag("v0.1.0", "tdd")).resolves.toBe(
      true,
    );
  });

  it("detects a skill deleted from disk but still tracked", async () => {
    await rm(join(root, ".apm", "skills", "tdd"), {
      recursive: true,
      force: true,
    });

    await expect(adapter().skillDivergesFromTag("v0.1.0", "tdd")).resolves.toBe(
      true,
    );
  });

  it("rejects a divergence check against a tag the clone lacks", async () => {
    await expect(
      adapter().skillDivergesFromTag("v9.9.9", "tdd"),
    ).rejects.toThrow();
  });

  it("sees no divergence in a tracked skill file the ignore rules cover", async () => {
    await writeFile(join(root, ".apm", "skills", "tdd", "notes.log"), "kept\n");
    await git("add", "-f", ".");
    await git("commit", "-m", "track an ignored file");
    await git("tag", "v0.2.0");
    await writeFile(join(root, ".gitignore"), "*.log\n");

    await expect(adapter().skillDivergesFromTag("v0.2.0", "tdd")).resolves.toBe(
      false,
    );
  });

  it("ignores changes outside the skill's own directory", async () => {
    await addSkill("other");
    await git("add", ".");
    await git("commit", "-m", "add other skill");

    await expect(adapter().skillDivergesFromTag("v0.1.0", "tdd")).resolves.toBe(
      false,
    );
  });

  it("rejects when no inventory root is configured", async () => {
    const broken = new InventoryGitAdapter({
      resolveRoot: async () => undefined,
      released: new ReleasedContentReader(),
      platform: process.platform,
    });
    await expect(broken.skillExistsAtTag("v0.1.0", "tdd")).rejects.toThrow();
  });

  // A deployed copy equal to these hashes is never read as local edits (#952).
  describe("reading a skill's files at a release", () => {
    const sha = (contents: string) =>
      `sha256:${createHash("sha256").update(contents).digest("hex")}`;
    const SKILL_MD = "---\nname: tdd\ndescription: A skill\n---\n";

    it("hashes every file under the skill, keyed inside the skill folder", async () => {
      await writeFile(
        join(root, ".apm", "skills", "tdd", "reference.md"),
        "how to drive the loop\n",
        "utf8",
      );
      await mkdir(join(root, ".apm", "skills", "tdd", "scripts"));
      await writeFile(
        join(root, ".apm", "skills", "tdd", "scripts", "run.sh"),
        "#!/bin/sh\n",
        "utf8",
      );
      await git("add", ".");
      await git("commit", "-m", "grow the skill");
      await git("tag", "v0.2.0");

      await expect(
        adapter().readSkillFilesAtTag("v0.2.0", "tdd"),
      ).resolves.toEqual(
        skillTree(
          Object.entries({
            "SKILL.md": sha(SKILL_MD),
            "reference.md": sha("how to drive the loop\n"),
            "scripts/run.sh": sha("#!/bin/sh\n"),
          }),
        ),
      );
    });

    it("leaves out the bytecode and operating-system files a release tracks", async () => {
      const skill = join(root, ".apm", "skills", "tdd");
      await mkdir(join(skill, "scripts", "__pycache__"), { recursive: true });
      await writeFile(join(skill, "scripts", "tool.py"), "print()\n", "utf8");
      await writeFile(
        join(skill, "scripts", "__pycache__", "tool.cpython-314.pyc"),
        "bytecode\n",
        "utf8",
      );
      await writeFile(join(skill, ".DS_Store"), "junk\n", "utf8");
      await git("add", "-f", ".");
      await git("commit", "-m", "track noise");
      await git("tag", "v0.2.0");

      await expect(
        adapter().readSkillFilesAtTag("v0.2.0", "tdd"),
      ).resolves.toEqual(
        skillTree(
          Object.entries({
            "SKILL.md": sha(SKILL_MD),
            "scripts/tool.py": sha("print()\n"),
          }),
        ),
      );
    });

    it("reads the release's content, never the working tree's", async () => {
      await writeFile(
        join(root, ".apm", "skills", "tdd", "SKILL.md"),
        "edited after the release\n",
        "utf8",
      );

      await expect(
        adapter().readSkillFilesAtTag("v0.1.0", "tdd"),
      ).resolves.toEqual(skillTree([["SKILL.md", sha(SKILL_MD)]]));
    });

    // A release published from Maestro is pushed, never tagged locally; the
    // clone holds it only where Maestro's own fetch put it (#1213).
    it("reads a release the clone holds only under Maestro's fetched tags", async () => {
      await writeFile(
        join(root, ".apm", "skills", "tdd", "SKILL.md"),
        "released elsewhere\n",
        "utf8",
      );
      await git("commit", "-am", "edit the skill");
      await git("update-ref", "refs/maestro/tags/v0.2.0", "HEAD");

      await expect(
        adapter().readSkillFilesAtTag("v0.2.0", "tdd"),
      ).resolves.toEqual(
        skillTree([["SKILL.md", sha("released elsewhere\n")]]),
      );
    });

    it("answers null for a tag the clone does not have", async () => {
      await expect(
        adapter().readSkillFilesAtTag("v9.9.9", "tdd"),
      ).resolves.toBeNull();
    });

    it("answers null for a skill the release does not hold", async () => {
      await expect(
        adapter().readSkillFilesAtTag("v0.1.0", "absent"),
      ).resolves.toBeNull();
    });

    it("answers null with no inventory root configured", async () => {
      const broken = new InventoryGitAdapter({
        resolveRoot: async () => undefined,
        released: new ReleasedContentReader(),
        platform: process.platform,
      });

      await expect(
        broken.readSkillFilesAtTag("v0.1.0", "tdd"),
      ).resolves.toBeNull();
    });
  });
});

describe("the pre-deploy sync through the Harness fetch gate", () => {
  // #666: Maestro's own clone never moves after a merge on GitHub, so
  // `git diff <tag> -- path` read the just-released skill as diverged.
  let base: string;
  let bareRemote: string;
  let root: string;
  let author: string;

  const git = (cwd: string, ...args: string[]) => run("git", args, { cwd });

  const addSkill = async (dir: string, name: string) => {
    await mkdir(join(dir, ".apm", "skills", name), { recursive: true });
    await writeFile(
      join(dir, ".apm", "skills", name, "SKILL.md"),
      `---\nname: ${name}\ndescription: A skill\n---\n`,
      "utf8",
    );
  };

  const prepare = preparedTree();

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-inventory-sync-"));
    bareRemote = join(base, "remote.git");
    author = join(base, "author");
    root = join(base, "root");
    await prepare(base, async () => {
      await run("git", ["init", "--bare", "-b", "main", bareRemote]);

      await git(base, "clone", bareRemote, author);
      await git(author, "config", "user.email", "test@example.com");
      await git(author, "config", "user.name", "Test");
      await addSkill(author, "tdd");
      await git(author, "add", ".");
      await git(author, "commit", "-m", "add tdd skill");
      await git(author, "tag", "v0.1.0");
      await git(author, "push", "origin", "main", "v0.1.0");

      await git(base, "clone", bareRemote, root);
    });
  });

  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  const adapter = () =>
    new InventoryGitAdapter({
      resolveRoot: async () => root,
      released: new ReleasedContentReader(),
      platform: process.platform,
    });

  // What a deploy runs first: the gate's fetch, never older than this call.
  const syncBeforeDeploy = () =>
    new HarnessFetchGate({
      git: new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }),
      freshness: {
        read: async () => ({ outcome: null, lastFetchedAt: null }),
        record: async () => {},
      },
      now: () => new Date(),
      fetched: () => {},
    }).fetchFresh(root);

  it("reads a carried-back change as released once it is, and moves nothing", async () => {
    await writeFile(
      join(author, ".apm", "skills", "tdd", "SKILL.md"),
      "---\nname: tdd\ndescription: Carried back\n---\n",
      "utf8",
    );
    await git(author, "commit", "-am", "carry back tdd");
    await git(author, "tag", "v0.2.0");
    await git(author, "push", "origin", "main", "v0.2.0");
    await writeFile(
      join(root, ".apm", "skills", "tdd", "SKILL.md"),
      "---\nname: tdd\ndescription: Carried back\n---\n",
      "utf8",
    );
    const before = await git(root, "rev-parse", "HEAD");

    await syncBeforeDeploy();

    await expect(adapter().skillDivergesFromTag("v0.2.0", "tdd")).resolves.toBe(
      false,
    );
    expect((await git(root, "status", "--porcelain")).stdout).toBe(
      " M .apm/skills/tdd/SKILL.md\n",
    );
    expect((await git(root, "rev-parse", "HEAD")).stdout).toBe(before.stdout);
  });

  it("reads a clean clone left behind by a merged release as no local change", async () => {
    await addSkill(author, "fresh");
    await git(author, "add", ".");
    await git(author, "commit", "-m", "add fresh skill");
    await git(author, "tag", "v0.2.0");
    await git(author, "push", "origin", "main", "v0.2.0");

    await expect(
      adapter().skillExistsAtTag("v0.2.0", "fresh"),
    ).rejects.toThrow();

    await syncBeforeDeploy();

    await expect(adapter().skillExistsAtTag("v0.2.0", "fresh")).resolves.toBe(
      true,
    );
    await expect(
      adapter().skillDivergesFromTag("v0.2.0", "fresh"),
    ).resolves.toBe(false);
  });

  it("reads promote's untracked copy of a released skill as the release it is", async () => {
    // #750: this clone's `main` lacks the path while an identical copy sits
    // untracked, which the tracked tree alone reads as a deletion.
    await addSkill(author, "fresh");
    await git(author, "add", ".");
    await git(author, "commit", "-m", "add fresh skill");
    await git(author, "tag", "v0.2.0");
    await git(author, "push", "origin", "main", "v0.2.0");
    await addSkill(root, "fresh");

    await syncBeforeDeploy();

    await expect(adapter().skillExistsAtTag("v0.2.0", "fresh")).resolves.toBe(
      true,
    );
    await expect(
      adapter().skillDivergesFromTag("v0.2.0", "fresh"),
    ).resolves.toBe(false);
  });

  it("finds a release whose commit no remote branch reaches, never as a local change", async () => {
    await git(author, "checkout", "--detach");
    await addSkill(author, "orphan");
    await git(author, "add", ".");
    await git(author, "commit", "-m", "add orphan skill off any branch");
    await git(author, "tag", "v0.3.0");
    await git(author, "push", "origin", "v0.3.0");

    await syncBeforeDeploy();

    await expect(adapter().skillExistsAtTag("v0.3.0", "orphan")).resolves.toBe(
      true,
    );
    await expect(
      adapter().skillDivergesFromTag("v0.3.0", "orphan"),
    ).resolves.toBe(false);
  });

  it("reads a moved release tag at its new commit, not the stale local one", async () => {
    await git(root, "fetch", "origin", "--tags");
    await addSkill(author, "fresh");
    await git(author, "add", ".");
    await git(author, "commit", "-m", "add fresh skill");
    await git(author, "tag", "--force", "v0.1.0");
    await git(author, "push", "origin", "main");
    await git(author, "push", "--force", "origin", "v0.1.0");

    await syncBeforeDeploy();

    await expect(adapter().skillExistsAtTag("v0.1.0", "fresh")).resolves.toBe(
      true,
    );
    await expect(
      adapter().skillDivergesFromTag("v0.1.0", "fresh"),
    ).resolves.toBe(false);
  });

  it("reads a released skill this clone has neither tracked nor on disk as no local change", async () => {
    await addSkill(author, "fresh");
    await git(author, "add", ".");
    await git(author, "commit", "-m", "add fresh skill");
    await git(author, "tag", "v0.2.0");
    await git(author, "push", "origin", "main", "v0.2.0");

    await run("git", ["-C", root, "fetch", "origin", "--tags"]);

    await expect(
      adapter().skillDivergesFromTag("v0.2.0", "fresh"),
    ).resolves.toBe(false);
  });

  it("leaves a clone with real local edits standing, never overwriting them", async () => {
    await writeFile(
      join(root, ".apm", "skills", "tdd", "SKILL.md"),
      "---\nname: tdd\ndescription: Edited locally, never pushed\n---\n",
      "utf8",
    );

    await syncBeforeDeploy();

    await expect(
      run("git", ["-C", root, "diff", "--", "."]).then(({ stdout }) => stdout),
    ).resolves.not.toBe("");
    await expect(adapter().skillDivergesFromTag("v0.1.0", "tdd")).resolves.toBe(
      true,
    );
  });
});
