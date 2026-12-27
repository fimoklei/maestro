import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { InMemoryCopyTree } from "../filesystem/copy-tree-fs.fake";
import { skillTree } from "../index";
import type { DeployTarget } from "./deploy-skill";
import { REPO_TOOL_ROOTS } from "./deploy-tools";
import { DeployedContentAdapter } from "./deployed-content";
import { DeployedLocation } from "./deployed-location";

const FAKE_REPO = "/repo";
const fakeRepoTarget: DeployTarget = { kind: "repo", repoPath: FAKE_REPO };
const sha = (bytes: Buffer) =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

function adapterOn(options: { release?: Record<string, string> | null } = {}) {
  const tree = new InMemoryCopyTree();
  const lockfilePath = `${FAKE_REPO}/apm.lock.yaml`;
  const releaseReads: string[] = [];
  const content = new DeployedContentAdapter({
    location: {
      platform: "linux",
      treeRoot: () => FAKE_REPO,
      lockfilePath: () => lockfilePath,
      toolRoots: () => REPO_TOOL_ROOTS,
    },
    fs: tree,
    ...(options.release === undefined
      ? {}
      : {
          inventoryGit: {
            readSkillFilesAtTag: async (tag: string) => {
              releaseReads.push(tag);
              if (options.release === null) {
                throw new Error("release unreadable");
              }
              return options.release === undefined
                ? null
                : skillTree(Object.entries(options.release));
            },
          },
        }),
  });
  const recordLockfile = (name: string) => {
    const lines = tree.filePaths().map((abs) => {
      const rel = abs.slice(FAKE_REPO.length + 1);
      return `      ${rel}: ${sha(tree.read(abs) ?? Buffer.alloc(0))}`;
    });
    tree.write(
      lockfilePath,
      [
        "dependencies:",
        `  - virtual_path: .apm/skills/${name}`,
        "    package_type: claude_skill",
        "    resolved_ref: v0.5.1",
        "    deployed_file_hashes:",
        ...lines,
        "    content_hash: sha256:opaque",
        "",
      ].join("\n"),
    );
  };
  return { tree, content, recordLockfile, lockfilePath, releaseReads };
}

const SUBTREES = [".claude/skills/tdd", ".agents/skills/tdd"];
const at = (rel: string) => `${FAKE_REPO}/${rel}`;
const classify = (
  content: ReturnType<typeof adapterOn>["content"],
  extra: { tools?: ("claude" | "codex")[]; release?: string } = {},
) =>
  content.readLockfile(fakeRepoTarget).then((lockfile) =>
    content.classify({
      target: fakeRepoTarget,
      name: "tdd",
      lockfile,
      ...extra,
    }),
  );

const writeYaml = (fake: ReturnType<typeof adapterOn>, yaml: string) =>
  fake.tree.write(fake.lockfilePath, yaml);

describe("DeployedContentAdapter (in-memory copy tree)", () => {
  it("reports not-deployed when the lockfile has no entry for the skill", async () => {
    const fake = adapterOn();
    writeYaml(
      fake,
      "dependencies:\n  - virtual_path: .apm/skills/grill\n    package_type: claude_skill\n    resolved_ref: v0.5.1\n    deployed_file_hashes:\n      .claude/skills/grill/SKILL.md: sha256:aaa\n    content_hash: sha256:opaque\n",
    );
    await expect(classify(fake.content)).resolves.toBe("not-deployed");
  });

  it("reports not-deployed when the target has no lockfile", async () => {
    const fake = adapterOn();
    await expect(classify(fake.content)).resolves.toBe("not-deployed");
  });

  it("reports lockfile-malformed for a present but non-YAML lockfile", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    writeYaml(fake, "dependencies: [unterminated\n");
    await expect(classify(fake.content)).resolves.toBe("lockfile-malformed");
  });

  it("reports lockfile-malformed for a present lockfile of the wrong shape", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    writeYaml(fake, "dependencies: not-a-list\n");
    await expect(classify(fake.content)).resolves.toBe("lockfile-malformed");
  });

  it("reports lockfile-malformed when this skill's own entry cannot be read", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    writeYaml(
      fake,
      "dependencies:\n  - virtual_path: skills/tdd\n    package_type: claude_skill\n    source: local\n",
    );
    await expect(classify(fake.content)).resolves.toBe("lockfile-malformed");
  });

  it("leaves another skill readable when one entry cannot be read", async () => {
    const fake = adapterOn();
    const body = "deployed\n";
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), body);
    writeYaml(
      fake,
      [
        "dependencies:",
        "  - virtual_path: skills/local-one",
        "    package_type: claude_skill",
        "    source: local",
        "  - virtual_path: skills/tdd",
        "    package_type: claude_skill",
        "    resolved_ref: v0.5.1",
        "    deployed_file_hashes:",
        `      .claude/skills/tdd/SKILL.md: ${sha(Buffer.from(body))}`,
        "",
      ].join("\n"),
    );
    await expect(classify(fake.content)).resolves.toBe("clean");
  });

  it("reports unverifiable for a legacy entry with no recorded hashes", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    writeYaml(
      fake,
      "dependencies:\n  - virtual_path: .apm/skills/tdd\n    package_type: claude_skill\n    resolved_ref: v0.5.1\n",
    );
    await expect(classify(fake.content)).resolves.toBe("unverifiable");
  });

  it("reports hand-made when files sit in a skill folder no lockfile entry lists", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    writeYaml(fake, "dependencies: []\n");
    await expect(classify(fake.content)).resolves.toBe("hand-made");
  });

  it("reports hand-made when files sit in a skill folder and the target has no lockfile", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "local\n");
    await expect(classify(fake.content)).resolves.toBe("hand-made");
  });

  it("reports hand-made for one tool's folder when the record lists only the other tool's", async () => {
    const fake = adapterOn();
    const body = "deployed\n";
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), body);
    fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "local\n");
    writeYaml(
      fake,
      [
        "dependencies:",
        "  - virtual_path: .apm/skills/tdd",
        "    package_type: claude_skill",
        "    resolved_ref: v0.5.1",
        "    deployed_files:",
        "      - .claude/skills/tdd",
        "      - .claude/skills/tdd/SKILL.md",
        "    deployed_file_hashes:",
        `      .claude/skills/tdd/SKILL.md: ${sha(Buffer.from(body))}`,
        "",
      ].join("\n"),
    );
    await expect(classify(fake.content)).resolves.toBe("hand-made");
    await expect(classify(fake.content, { tools: ["claude"] })).resolves.toBe(
      "clean",
    );
  });

  it("reports unverifiable when the record lists the folder but holds no hashes", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    writeYaml(
      fake,
      [
        "dependencies:",
        "  - repo_url: acme/harness",
        "    package_type: apm_package",
        "    resolved_ref: v0.6.0",
        "    deployed_files:",
        "      - .claude/skills/tdd",
        "      - .claude/skills/tdd/SKILL.md",
        "",
      ].join("\n"),
    );
    await expect(classify(fake.content)).resolves.toBe("unverifiable");
  });

  describe("handMadeFolders", () => {
    it("names every skill folder whose files no lockfile entry lists", async () => {
      const fake = adapterOn();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "local\n");
      fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "local\n");
      const lockfile = await fake.content.readLockfile(fakeRepoTarget);
      await expect(
        fake.content.handMadeFolders({
          target: fakeRepoTarget,
          name: "tdd",
          lockfile,
        }),
      ).resolves.toEqual([at(".claude/skills/tdd"), at(".agents/skills/tdd")]);
    });

    it("names none for a copy the record lists, hashes or not", async () => {
      const fake = adapterOn();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
      writeYaml(
        fake,
        "dependencies:\n  - virtual_path: .apm/skills/tdd\n    package_type: claude_skill\n    resolved_ref: v0.5.1\n",
      );
      const lockfile = await fake.content.readLockfile(fakeRepoTarget);
      await expect(
        fake.content.handMadeFolders({
          target: fakeRepoTarget,
          name: "tdd",
          lockfile,
        }),
      ).resolves.toEqual([]);
    });
  });

  it("reports not-deployed when the deployed copy was fully deleted", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    fake.recordLockfile("tdd");
    fake.tree.remove(at(".claude/skills/tdd"));
    fake.tree.remove(at(".agents/skills/tdd"));
    await expect(classify(fake.content)).resolves.toBe("not-deployed");
  });

  it("diverges when only some recorded files were deleted (partial)", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "one\n");
    fake.tree.write(at(".claude/skills/tdd/tests.md"), "two\n");
    fake.recordLockfile("tdd");
    fake.tree.remove(at(".claude/skills/tdd/tests.md"));
    await expect(classify(fake.content)).resolves.toBe("diverged");
  });

  it("reports unreadable when a deploy subtree is a file, not a directory", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    fake.recordLockfile("tdd");
    fake.tree.remove(at(".claude/skills/tdd"));
    fake.tree.write(at(".claude/skills/tdd"), "not a directory\n");
    await expect(classify(fake.content)).resolves.toBe("unreadable");
  });

  it("reports unreadable when a deployed subtree cannot be listed", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    fake.recordLockfile("tdd");
    fake.tree.setUnreadable(at(".claude/skills/tdd"));
    await expect(classify(fake.content)).resolves.toBe("unreadable");
  });

  it("reports unreadable over a malformed lockfile when a subtree cannot be listed", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "deployed\n");
    writeYaml(fake, "dependencies: not-a-list\n");
    fake.tree.setUnreadable(at(".claude/skills/tdd"));
    await expect(classify(fake.content)).resolves.toBe("unreadable");
  });

  it("leaves a skill whose name extends this one out of its baseline", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "tdd\n");
    fake.tree.write(at(".claude/skills/tddx/SKILL.md"), "tddx\n");
    fake.recordLockfile("tdd");
    await expect(classify(fake.content)).resolves.toBe("clean");
  });

  it("hashes a binary file from its raw bytes", async () => {
    const fake = adapterOn();
    fake.tree.write(
      at(".claude/skills/tdd/logo.png"),
      Buffer.from([0x89, 0xff, 0xfe, 0x00]),
    );
    fake.recordLockfile("tdd");
    await expect(classify(fake.content)).resolves.toBe("clean");
  });

  it("is clean when every deployed file matches its recorded hash", async () => {
    const fake = adapterOn();
    for (const subtree of SUBTREES) {
      fake.tree.write(at(`${subtree}/SKILL.md`), "skill\n");
    }
    fake.recordLockfile("tdd");
    await expect(classify(fake.content)).resolves.toBe("clean");
  });

  it("diverges when a deployed file was edited after install", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
    fake.recordLockfile("tdd");
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill, edited\n");
    await expect(classify(fake.content)).resolves.toBe("diverged");
  });

  it("diverges on an untracked file the lockfile never recorded", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
    fake.recordLockfile("tdd");
    fake.tree.write(at(".claude/skills/tdd/STRAY.md"), "stray\n");
    await expect(classify(fake.content)).resolves.toBe("diverged");
  });

  it("diverges when the codex .agents copy is edited but .claude is clean", async () => {
    const fake = adapterOn();
    for (const subtree of SUBTREES) {
      fake.tree.write(at(`${subtree}/SKILL.md`), "skill\n");
    }
    fake.recordLockfile("tdd");
    fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "codex edit\n");
    await expect(classify(fake.content)).resolves.toBe("diverged");
  });

  it("diverges on an edited .agents copy the lockfile never recorded", async () => {
    const fake = adapterOn();
    for (const subtree of SUBTREES) {
      fake.tree.write(at(`${subtree}/SKILL.md`), "skill\n");
    }
    fake.recordLockfile("tdd");
    fake.tree.write(at(".agents/skills/tdd/NOTES.md"), "codex notes\n");
    await expect(classify(fake.content)).resolves.toBe("diverged");
  });

  it("verifies a copy apm recorded under a package type it could not manage", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
    writeYaml(
      fake,
      [
        "dependencies:",
        "  - virtual_path: .apm/skills/tdd",
        "    package_type: hybrid",
        "    resolved_ref: v0.5.1",
        "    deployed_file_hashes:",
        `      .claude/skills/tdd/SKILL.md: ${sha(Buffer.from("skill\n"))}`,
        "    content_hash: sha256:opaque",
        "",
      ].join("\n"),
    );
    await expect(classify(fake.content)).resolves.toBe("clean");
  });

  it("scopes the comparison to the tools the write targets", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
    fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "skill\n");
    fake.recordLockfile("tdd");
    fake.tree.remove(at(".agents/skills/tdd"));
    await expect(classify(fake.content, { tools: ["claude"] })).resolves.toBe(
      "clean",
    );
    await expect(classify(fake.content)).resolves.toBe("diverged");
  });

  it("does not refuse a single-tool redeploy over a prior two-tool lockfile", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
    fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "skill\n");
    fake.recordLockfile("tdd");
    fake.tree.remove(at(".agents/skills/tdd"));
    await expect(classify(fake.content, { tools: ["claude"] })).resolves.toBe(
      "clean",
    );
  });

  it("still catches an edit in a targeted tool when scoped", async () => {
    const fake = adapterOn();
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
    fake.recordLockfile("tdd");
    fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "edited\n");
    await expect(classify(fake.content, { tools: ["claude"] })).resolves.toBe(
      "diverged",
    );
  });

  describe("against the chosen release", () => {
    const release = {
      "SKILL.md": sha(Buffer.from("release\n")),
    };

    it("never reads the release for a copy that matches its record", async () => {
      const fake = adapterOn({ release });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.recordLockfile("tdd");
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "clean",
      );
      expect(fake.releaseReads).toEqual([]);
    });

    it("reads a copy equal in full to the chosen release as clean", async () => {
      const fake = adapterOn({ release });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.recordLockfile("tdd");
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "release\n");
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "clean",
      );
    });

    it("keeps a copy with a file the release does not have protected", async () => {
      const fake = adapterOn({ release });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "release\n");
      fake.recordLockfile("tdd");
      fake.tree.write(at(".claude/skills/tdd/NOTES.md"), "mine\n");
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "diverged",
      );
    });

    it("keeps the copy protected when the release cannot be read", async () => {
      const fake = adapterOn({ release: null });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.recordLockfile("tdd");
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "release\n");
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "diverged",
      );
      expect(fake.releaseReads).toEqual(["v0.6.0"]);
    });

    it("keeps the copy protected when no release was chosen", async () => {
      const fake = adapterOn({ release });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.recordLockfile("tdd");
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "release\n");
      await expect(classify(fake.content)).resolves.toBe("diverged");
      expect(fake.releaseReads).toEqual([]);
    });

    it("reads a single-tool copy as clean when that tool equals the release, whatever the other tool holds", async () => {
      const fake = adapterOn({ release });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "skill\n");
      fake.recordLockfile("tdd");
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "release\n");
      fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "mine\n");
      await expect(
        classify(fake.content, { tools: ["claude"], release: "v0.6.0" }),
      ).resolves.toBe("clean");
    });
    it("keeps a copy missing a file the release has protected", async () => {
      const fake = adapterOn({
        release: { ...release, "NOTES.md": sha(Buffer.from("notes\n")) },
      });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "release\n");
      fake.tree.write(at(".claude/skills/tdd/NOTES.md"), "notes\n");
      fake.recordLockfile("tdd");
      fake.tree.remove(at(".claude/skills/tdd/NOTES.md"));
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "diverged",
      );
    });

    it("keeps one tool's edited copy protected when the other matches", async () => {
      const fake = adapterOn({ release });
      for (const subtree of SUBTREES) {
        fake.tree.write(at(`${subtree}/SKILL.md`), "release\n");
      }
      fake.recordLockfile("tdd");
      fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "mine\n");
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "diverged",
      );
    });

    it("reads a copy as clean when each tool's folder equals its record or the release", async () => {
      const fake = adapterOn({ release });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "release\n");
      fake.recordLockfile("tdd");
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "release\n");
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "clean",
      );
    });

    it("reads a copy as clean when one folder still equals its record and the other equals the release", async () => {
      const fake = adapterOn({ release });
      for (const subtree of SUBTREES) {
        fake.tree.write(at(`${subtree}/SKILL.md`), "skill\n");
      }
      fake.recordLockfile("tdd");
      fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "release\n");
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "clean",
      );
    });

    it("reads a copy as clean when one folder is absent and the other equals the release", async () => {
      const fake = adapterOn({ release });
      for (const subtree of SUBTREES) {
        fake.tree.write(at(`${subtree}/SKILL.md`), "skill\n");
      }
      fake.recordLockfile("tdd");
      fake.tree.remove(at(".claude/skills/tdd"));
      fake.tree.write(at(".agents/skills/tdd/SKILL.md"), "release\n");
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "clean",
      );
    });

    it("reads a copy as at its release when it equals its record and the release cannot be read", async () => {
      const fake = adapterOn({ release: null });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.recordLockfile("tdd");
      const reading = fake.content.openReading({
        target: fakeRepoTarget,
        release: "v0.6.0",
        tags: ["v0.6.0"],
        lockfile: await fake.content.readLockfile(fakeRepoTarget),
      });
      await expect(reading.read("tdd", "claude")).resolves.toEqual({
        kind: "at-release",
      });
    });

    it("names v0.9.0 as the older release a copy is still at under v0.10.0", async () => {
      const tree = new InMemoryCopyTree();
      const content = new DeployedContentAdapter({
        location: {
          platform: "linux",
          treeRoot: () => FAKE_REPO,
          lockfilePath: () => `${FAKE_REPO}/apm.lock.yaml`,
          toolRoots: () => REPO_TOOL_ROOTS,
        },
        fs: tree,
        inventoryGit: {
          readSkillFilesAtTag: async (tag: string) =>
            skillTree([["SKILL.md", sha(Buffer.from(`${tag}\n`))]]),
        },
      });
      tree.write(at(".claude/skills/tdd/SKILL.md"), "v0.9.0\n");
      const reading = content.openReading({
        target: fakeRepoTarget,
        release: "v0.10.0",
        tags: ["v0.10.0", "v0.9.0"],
        lockfile: "missing",
      });
      await expect(reading.readWritten("tdd", "claude")).resolves.toEqual({
        kind: "not-updated",
        stillAt: "v0.9.0",
        targetRelease: "v0.10.0",
      });
    });

    it("reads a copy with no recorded hashes as unverifiable, release or not", async () => {
      const fake = adapterOn({ release });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "release\n");
      writeYaml(
        fake,
        "dependencies:\n  - virtual_path: .apm/skills/tdd\n    package_type: claude_skill\n    resolved_ref: v0.5.1\n",
      );
      await expect(classify(fake.content, { release: "v0.6.0" })).resolves.toBe(
        "unverifiable",
      );
    });
  });

  describe("a symlinked file", () => {
    it("is hashed through the link, as the copy reads it", async () => {
      const fake = adapterOn();
      fake.tree.write("/elsewhere/SKILL.md", "skill\n");
      fake.tree.symlink(
        at(".claude/skills/tdd/SKILL.md"),
        "/elsewhere/SKILL.md",
      );
      writeYaml(
        fake,
        [
          "dependencies:",
          "  - virtual_path: .apm/skills/tdd",
          "    package_type: claude_skill",
          "    resolved_ref: v0.5.1",
          "    deployed_file_hashes:",
          `      .claude/skills/tdd/SKILL.md: ${sha(Buffer.from("skill\n"))}`,
          "",
        ].join("\n"),
      );
      await expect(classify(fake.content)).resolves.toBe("clean");
    });

    it("reads as unreadable when the link dangles", async () => {
      const fake = adapterOn();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.recordLockfile("tdd");
      fake.tree.symlink(at(".claude/skills/tdd/NOTES.md"), "/gone/NOTES.md");
      await expect(classify(fake.content)).resolves.toBe("unreadable");
    });

    it("reads a dangling lockfile link as no lockfile", async () => {
      const fake = adapterOn();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.tree.symlink(fake.lockfilePath, "/gone/apm.lock.yaml");
      await expect(classify(fake.content)).resolves.toBe("hand-made");
    });

    it("reads a looping lockfile link as malformed, never as no lockfile", async () => {
      const fake = adapterOn();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.tree.symlink(fake.lockfilePath, at("loop.yaml"));
      fake.tree.symlink(at("loop.yaml"), fake.lockfilePath);
      await expect(classify(fake.content)).resolves.toBe("lockfile-malformed");
    });
  });

  describe("linkedDestination", () => {
    it("names the tool folder when the tool's whole skills folder is a link", async () => {
      const fake = adapterOn();
      fake.tree.symlink(at(".claude/skills"), "/elsewhere/skills");
      await expect(
        fake.content.linkedDestination({
          target: fakeRepoTarget,
          name: "tdd",
          tools: ["claude"],
        }),
      ).resolves.toEqual({ kind: "tool-folder", path: at(".claude/skills") });
    });

    it("names the linked tool folder before a linked skill folder", async () => {
      const fake = adapterOn();
      fake.tree.symlink(at(".claude/skills/tdd"), "/elsewhere/tdd");
      fake.tree.symlink(at(".agents/skills"), "/elsewhere/skills");
      await expect(
        fake.content.linkedDestination({ target: fakeRepoTarget, name: "tdd" }),
      ).resolves.toEqual({ kind: "tool-folder", path: at(".agents/skills") });
    });

    it("names the skill folder that is a link", async () => {
      const fake = adapterOn();
      fake.tree.symlink(at(".claude/skills/tdd"), "/elsewhere/tdd");
      await expect(
        fake.content.linkedDestination({
          target: fakeRepoTarget,
          name: "tdd",
        }),
      ).resolves.toEqual({
        kind: "skill-folder",
        path: at(".claude/skills/tdd"),
      });
    });

    it("returns null when every destination is a real folder or absent", async () => {
      const fake = adapterOn();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      await expect(
        fake.content.linkedDestination({
          target: fakeRepoTarget,
          name: "tdd",
        }),
      ).resolves.toBeNull();
    });

    it.each([
      [".agents/skills/tdd", "/elsewhere/tdd"],
      [".agents/skills", "/elsewhere/skills"],
    ])(
      "checks only the tools this write targets, past a link at %s",
      async (link, target) => {
        const fake = adapterOn();
        fake.tree.symlink(at(link), target);
        await expect(
          fake.content.linkedDestination({
            target: fakeRepoTarget,
            name: "tdd",
            tools: ["claude"],
          }),
        ).resolves.toBeNull();
      },
    );
  });

  describe("contentDigest", () => {
    it("changes when a byte of the deployed copy changes", async () => {
      const fake = adapterOn();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      const before = await fake.content.contentDigest({
        target: fakeRepoTarget,
        name: "tdd",
      });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill!\n");
      const after = await fake.content.contentDigest({
        target: fakeRepoTarget,
        name: "tdd",
      });
      expect(after).not.toBe(before);
    });

    it("gives two different local edits two different digests (b7d14a1b)", async () => {
      const fake = adapterOn();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "skill\n");
      fake.recordLockfile("tdd");
      const digest = async () =>
        fake.content.contentDigest({ target: fakeRepoTarget, name: "tdd" });
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "edit one\n");
      const first = await digest();
      fake.tree.write(at(".claude/skills/tdd/SKILL.md"), "edit two\n");
      const second = await digest();
      expect(first).not.toBeNull();
      expect(second).not.toBe(first);
    });

    it("reads an absent copy as an empty digest, not as a failure", async () => {
      const fake = adapterOn();
      await expect(
        fake.content.contentDigest({ target: fakeRepoTarget, name: "tdd" }),
      ).resolves.toBe("");
    });
  });
});

describe("DeployedContentAdapter, global target", () => {
  it("is clean when the HOME copy matches the hash its ~/.apm lockfile records", async () => {
    const tree = new InMemoryCopyTree();
    const content = new DeployedContentAdapter({
      location: new DeployedLocation(
        { HOME: "/home/fake" } as NodeJS.ProcessEnv,
        (path) => path,
        "linux",
      ),
      fs: tree,
    });
    tree.write("/home/fake/.claude/skills/tdd/SKILL.md", "skill\n");
    tree.write(
      "/home/fake/.apm/apm.lock.yaml",
      [
        "dependencies:",
        "  - virtual_path: .apm/skills/tdd",
        "    package_type: claude_skill",
        "    resolved_ref: v0.5.1",
        "    deployed_file_hashes:",
        `      .claude/skills/tdd/SKILL.md: ${sha(Buffer.from("skill\n"))}`,
        "    content_hash: sha256:opaque",
        "",
      ].join("\n"),
    );

    await expect(
      content.classify({
        target: { kind: "global" },
        name: "tdd",
        lockfile: await content.readLockfile({ kind: "global" }),
      }),
    ).resolves.toBe("clean");
  });

  describe("with CLAUDE_CONFIG_DIR outside HOME", () => {
    const moved = () => {
      const tree = new InMemoryCopyTree();
      const content = new DeployedContentAdapter({
        location: new DeployedLocation(
          { HOME: "/home/fake", CLAUDE_CONFIG_DIR: "/work/claude" },
          (path) => path,
          "linux",
        ),
        fs: tree,
      });
      tree.write("/work/claude/skills/tdd/SKILL.md", "skill\n");
      tree.write(
        "/home/fake/.apm/apm.lock.yaml",
        [
          "dependencies:",
          "  - virtual_path: .apm/skills/tdd",
          "    package_type: claude_skill",
          "    resolved_ref: v0.5.1",
          "    deployed_file_hashes:",
          `      /work/claude/skills/tdd/SKILL.md: ${sha(Buffer.from("skill\n"))}`,
          "    content_hash: sha256:opaque",
          "",
        ].join("\n"),
      );
      const classify = async () =>
        content.classify({
          target: { kind: "global" },
          name: "tdd",
          tools: ["claude"],
          lockfile: await content.readLockfile({ kind: "global" }),
        });
      return { tree, classify };
    };

    it("reads the moved copy clean against its absolute record", async () => {
      await expect(moved().classify()).resolves.toBe("clean");
    });

    it("guards an edit in the moved copy", async () => {
      const { tree, classify } = moved();
      tree.write("/work/claude/skills/tdd/SKILL.md", "edited\n");
      await expect(classify()).resolves.toBe("diverged");
    });
  });
});
