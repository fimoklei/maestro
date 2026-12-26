import { rename } from "node:fs/promises";
import { join } from "node:path";
import { HarnessGitAdapter, ReleasedContentReader } from "@maestro/core";
import { describe, expect, it, vi } from "vitest";
import { git, useHarnessStages } from "../helpers/harness-stages";

describe("answers about a fixed commit", { timeout: 40_000 }, () => {
  const stages = useHarnessStages();

  const adapter = () =>
    new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    });

  const headCommit = async () =>
    (await git(stages.root, "rev-parse", "HEAD")).stdout.trim();

  const readAll = async (harness: HarnessGitAdapter, ref: string) => ({
    primitives: await harness.readPrimitives(stages.root, ref),
    list: await harness.readListHash(stages.root, ref, { type: "categories" }),
    rootFiles: await harness.readRootFiles(stages.root, ref),
    file: await harness.readFileAt(stages.root, ref, "apm.yml", 1_000),
    manifests: await harness.readSkillManifests(stages.root, ref, ["tdd"]),
  });

  const nothing = {
    primitives: null,
    list: null,
    rootFiles: null,
    file: null,
    manifests: { tdd: null },
  };

  const everything = {
    primitives: [
      {
        type: "skill",
        name: "tdd",
        hash: expect.stringMatching(/^[0-9a-f]{40}$/),
      },
    ],
    list: { hash: null },
    rootFiles: ["apm.yml"],
    file: { kind: "text", text: "name: harness\n" },
    manifests: { tdd: "---\ndescription: as published\n---\n" },
  };

  const hideClone = () =>
    rename(join(stages.root, ".git"), join(stages.root, "hidden-git"));

  it("are remembered under the commit's full ID", async () => {
    const harness = adapter();
    const commit = await headCommit();
    const first = await readAll(harness, commit);
    await hideClone();

    expect(first).toEqual(everything);
    expect(await readAll(harness, commit)).toEqual(first);
  });

  it("are never remembered under HEAD, a branch or a tag", async () => {
    const harness = adapter();
    const names = ["HEAD", "refs/remotes/origin/main", "v0.1.0"];
    for (const name of names) {
      expect(await readAll(harness, name)).toEqual(everything);
    }
    await hideClone();

    for (const name of names) {
      expect(await readAll(harness, name)).toEqual(nothing);
    }
  });

  it("follow HEAD, a branch and a tag to a new commit", async () => {
    const harness = adapter();
    const namesAt = async (ref: string) =>
      (await harness.readPrimitives(stages.root, ref))?.map(({ name }) => name);
    const refs = ["HEAD", "refs/remotes/origin/main", "refs/tags/v0.1.0"];
    for (const ref of refs) {
      expect(await namesAt(ref)).toEqual(["tdd"]);
    }

    await stages.writeSkill("grill", "a new skill");
    await git(stages.root, "add", ".");
    await git(stages.root, "commit", "-m", "add grill");
    await git(stages.root, "update-ref", "refs/remotes/origin/main", "HEAD");
    await git(stages.root, "tag", "-f", "v0.1.0");

    for (const ref of refs) {
      expect(await namesAt(ref)).toEqual(["grill", "tdd"]);
    }
  });

  it("are asked again after a failed read", async () => {
    const harness = adapter();
    const commit = await headCommit();
    vi.stubEnv("PATH", join(stages.base, "no-binaries"));
    const failed = await readAll(harness, commit);
    vi.unstubAllEnvs();

    expect(failed).toEqual(nothing);
    expect(await readAll(harness, commit)).toEqual(everything);
  });

  it("read a commit as unread until a fetch brings it into the clone", async () => {
    const harness = adapter();
    const teammate = await stages.cloneTeammate();
    await git(teammate, "commit", "--allow-empty", "-m", "teammate");
    await git(teammate, "push", "-q", "origin", "HEAD:main");
    const commit = (await git(teammate, "rev-parse", "HEAD")).stdout.trim();
    const before = await readAll(harness, commit);
    await harness.fetch(stages.root);

    expect(before).toEqual(nothing);
    expect(await readAll(harness, commit)).toEqual(everything);
  });
});
