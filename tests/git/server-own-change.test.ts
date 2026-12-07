import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  HarnessState,
  LocalEditsSkill,
  PrimitiveDeletionCheck,
  SkillFolder,
} from "@maestro/core";
import { describe, expect, it } from "vitest";
import {
  git,
  type HarnessStagesApp,
  request,
  rowsOf,
  useHarnessStages,
} from "../helpers/harness-stages";

const RELEASED = "---\ndescription: as published\n---\n";
const MY_FIX = "---\nname: tdd\ndescription: My fix.\n---\n\nBody.\n";
const PROMPT = "---\ndescription: Team tips\n---\nKeep it short.\n";

const sha = (text: string) =>
  `sha256:${createHash("sha256").update(text).digest("hex")}`;

describe("own change across the Harness screen, imports and Delete skill", {
  timeout: 60_000,
}, () => {
  const stages = useHarnessStages();

  const post = (app: HarnessStagesApp, path: string, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const promptIn = (dir: string) =>
    join(dir, ".maestro", "prompts", "commit-tips.md");

  const mergeOnGitHubWithoutPulling = async (app: HarnessStagesApp) => {
    const teammate = await stages.cloneTeammate();
    await mkdir(join(teammate, ".apm", "skills", "tdd"), { recursive: true });
    await writeFile(
      join(teammate, ".apm", "skills", "tdd", "SKILL.md"),
      "---\ndescription: merged on GitHub\n---\n",
    );
    await mkdir(join(teammate, ".maestro", "prompts"), { recursive: true });
    await writeFile(promptIn(teammate), PROMPT);
    await git(teammate, "add", ".");
    await git(teammate, "commit", "-m", "merged pull requests");
    await git(teammate, "push", "origin", "HEAD:main");
    await stages.refresh(app);
    await stages.writeSkill("tdd", "merged on GitHub");
    await mkdir(join(stages.root, ".maestro", "prompts"), { recursive: true });
    await writeFile(promptIn(stages.root), PROMPT);
  };

  const proposalNames = async (app: HarnessStagesApp) =>
    rowsOf(((await stages.refresh(app)) as HarnessState).stages.proposal).map(
      ({ type, name }) => `${type}/${name}`,
    );

  const deletionChecks = async (app: HarnessStagesApp) =>
    (await (
      await app.request("/api/harness/primitive/delete/check")
    ).json()) as Record<
      "skill" | "prompt",
      Record<string, PrimitiveDeletionCheck>
    >;

  const ownChangeOf = (check: PrimitiveDeletionCheck | undefined) =>
    check?.inClone === true ? check.ownChange : null;

  const skillsFolder = async () => {
    const folder = join(stages.base, "my-skills");
    await mkdir(join(folder, "tdd"), { recursive: true });
    await writeFile(join(folder, "tdd", "SKILL.md"), MY_FIX);
    return folder;
  };

  const scannedTdd = async (app: HarnessStagesApp, source: string) => {
    const scan = (await (
      await post(app, "/api/harness/import/skills/check", { source })
    ).json()) as { folders: SkillFolder[] };
    return scan.folders.find((folder) => folder.entry === "tdd");
  };

  const deployedRepo = async (app: HarnessStagesApp) => {
    const repo = join(stages.base, "app");
    const deployed = join(repo, ".claude", "skills", "tdd");
    await mkdir(deployed, { recursive: true });
    await git(stages.base, "init", repo);
    await writeFile(join(deployed, "SKILL.md"), MY_FIX);
    await writeFile(
      join(repo, "apm.lock.yaml"),
      [
        "dependencies:",
        "- virtual_path: .apm/skills/tdd",
        "  resolved_ref: v0.1.0",
        "  package_type: claude_skill",
        "  host: github.com",
        "  repo_url: acme/harness",
        "  deployed_files:",
        "  - .claude/skills/tdd",
        "  - .claude/skills/tdd/SKILL.md",
        "  deployed_file_hashes:",
        `    .claude/skills/tdd/SKILL.md: '${sha(RELEASED)}'`,
        "",
      ].join("\n"),
    );
    expect(
      (await post(app, "/api/registry/repos", { path: repo })).status,
    ).toBe(201);
    return { kind: "repo", repoPath: repo };
  };

  const localEdits = async (app: HarnessStagesApp, target: unknown) =>
    (
      (await (
        await post(app, "/api/deploy/import-local-edits/check", { target })
      ).json()) as { skills: LocalEditsSkill[] }
    ).skills;

  const heldSkill = () =>
    readFile(join(stages.root, ".apm", "skills", "tdd", "SKILL.md"), "utf8");

  it("finds no own change in a lagging clone on the Harness screen and in Delete skill", async () => {
    const app = stages.makeApp();
    await mergeOnGitHubWithoutPulling(app);

    const checks = await deletionChecks(app);

    expect(await proposalNames(app)).toEqual([]);
    expect(ownChangeOf(checks.skill.tdd)).toBe(false);
    expect(ownChangeOf(checks.prompt["commit-tips"])).toBe(false);
  });

  it("imports over a lagging clone through Import skills without asking", async () => {
    const app = stages.makeApp();
    await mergeOnGitHubWithoutPulling(app);
    const source = await skillsFolder();

    const listed = await scannedTdd(app, source);
    const imported = await post(app, "/api/harness/import/skills", {
      source,
      entries: [{ entry: "tdd", replace: true, replaceOwnChange: false }],
    });

    expect(listed).toMatchObject({ refusal: null, ownChange: false });
    expect(await imported.json()).toMatchObject({
      outcomes: [{ entry: "tdd", refusal: null }],
    });
    expect(await heldSkill()).toBe(MY_FIX);
  });

  it("imports over a lagging clone through Import local edits without asking", async () => {
    const app = stages.makeApp();
    await mergeOnGitHubWithoutPulling(app);
    const target = await deployedRepo(app);

    const listed = await localEdits(app, target);
    const imported = await post(app, "/api/deploy/import-local-edits", {
      target,
      names: ["tdd"],
      undo: ["tdd"],
      replace: [],
      selected: [],
    });

    expect(listed).toEqual([
      { name: "tdd", refusal: null, undoesNewerSince: "v0.1.0" },
    ]);
    expect(await imported.json()).toEqual({
      outcomes: [{ name: "tdd", refusal: null }],
    });
    expect(await heldSkill()).toBe(MY_FIX);
  });

  it("agrees on a real own change in every caller, and leaves it unless checked", async () => {
    const app = stages.makeApp();
    await stages.writeSkill("tdd", "work in progress");
    const target = await deployedRepo(app);
    const source = await skillsFolder();

    const checks = await deletionChecks(app);
    const listed = await localEdits(app, target);
    const scanned = await scannedTdd(app, source);
    const unchecked = await post(app, "/api/deploy/import-local-edits", {
      target,
      names: ["tdd"],
      undo: [],
      replace: [],
      selected: [],
    });

    expect(await proposalNames(app)).toEqual(["skill/tdd"]);
    expect(ownChangeOf(checks.skill.tdd)).toBe(true);
    expect(listed).toEqual([
      {
        name: "tdd",
        refusal: null,
        undoesNewerSince: "v0.1.0",
        ownChange: true,
      },
    ]);
    expect(scanned).toMatchObject({ refusal: null, ownChange: true });
    expect(await unchecked.json()).toEqual({
      outcomes: [{ name: "tdd", refusal: "replaces-own-change" }],
    });
    expect(await heldSkill()).toBe("---\ndescription: work in progress\n---\n");
  });

  it("finds no own change where the clone holds what its open proposal holds", async () => {
    const app = stages.makeApp();
    await stages.writeSkill("tdd", "proposed");
    expect((await stages.promote(app, "tdd")).status).toBe(200);
    stages.answer([request()]);
    const target = await deployedRepo(app);

    const checks = await deletionChecks(app);
    const listed = await localEdits(app, target);

    expect(await proposalNames(app)).toEqual([]);
    expect(ownChangeOf(checks.skill.tdd)).toBe(false);
    expect(listed).toMatchObject([{ name: "tdd", refusal: null }]);
    expect(listed[0]).not.toHaveProperty("ownChange");
  });
});
