import { execFile } from "node:child_process";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { ApmCliDriver, type DeployTarget } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sandboxHomeEnv } from "../../scripts/lib/sandbox-home-env.mjs";

const run = promisify(execFile);

const floorApm = process.env.MAESTRO_FLOOR_APM ?? "";
const enabled = process.env.MAESTRO_REAL_APM === "1" && floorApm !== "";

const HARNESS = "fimoklei/maestro-test-harness";
const REF = `github.com/${HARNESS}#v0.6.0`;
const FIRST = "prototype";
const ADDED = "tdd";
const COPY_FOLDERS = [".claude/skills", ".agents/skills"];

describe.runIf(enabled)("real apm upgrade canary", () => {
  let home: string;
  let repo: string;

  beforeEach(async () => {
    home = await realpath(
      await mkdtemp(join(tmpdir(), "maestro-upgrade-home-")),
    );
    repo = join(home, "repo");
    await mkdir(repo);
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  const driverOn = (apm: string) =>
    new ApmCliDriver({
      run: (_file, args, options) =>
        run(apm, args, {
          ...options,
          env: {
            ...process.env,
            ...sandboxHomeEnv(home),
            CLAUDE_CONFIG_DIR: undefined,
          },
        }),
      prepareGlobalCwd: async () => {
        const cwd = join(home, ".apm-scratch");
        await mkdir(cwd, { recursive: true });
        return cwd;
      },
      formerClaudeProfiles: async () => [],
    });

  it.each([
    { scope: "global", copies: "", state: ".apm" },
    { scope: "repo", copies: "repo", state: "repo" },
  ])(
    "adds to and removes a $scope install the floor apm made",
    {
      timeout: 180_000,
    },
    async ({ scope, copies, state }) => {
      const target: DeployTarget =
        scope === "global"
          ? { kind: "global" }
          : { kind: "repo", repoPath: repo };
      const copyOf = (folder: string, skill: string) =>
        join(home, copies, folder, skill, "SKILL.md");
      const deploy = { target, ref: REF, tools: ["claude", "codex"] as const };

      const before = await driverOn(floorApm).deploySkill({
        ...deploy,
        skills: [FIRST],
      });
      expect(before).toEqual({ ok: true });

      const upgraded = driverOn("apm");
      const added = await upgraded.deploySkill({
        ...deploy,
        skills: [FIRST, ADDED],
      });
      expect(added).toEqual({ ok: true });
      for (const folder of COPY_FOLDERS)
        for (const skill of [FIRST, ADDED])
          await expect(access(copyOf(folder, skill))).resolves.toBeUndefined();

      expect(await upgraded.removeSkill({ target, ref: REF })).toEqual({
        ok: true,
      });
      for (const folder of COPY_FOLDERS)
        for (const skill of [FIRST, ADDED])
          await expect(access(copyOf(folder, skill))).rejects.toThrow();
      expect(
        await readFile(join(home, state, "apm.yml"), "utf8"),
      ).not.toContain(HARNESS);
    },
  );
});

describe.runIf(!enabled)("real apm upgrade canary (skipped)", () => {
  it("is disabled without MAESTRO_REAL_APM=1 and MAESTRO_FLOOR_APM", () => {
    expect(enabled).toBe(false);
  });
});
