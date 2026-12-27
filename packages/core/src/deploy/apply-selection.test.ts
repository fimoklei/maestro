import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryCopyTree } from "../filesystem/copy-tree-fs.fake";
import { ConfigStore } from "../registry/config-store";
import { type SelectionWrite, SelectionWriter } from "./apply-selection";
import { CopySetAside } from "./copy-set-aside";
import {
  REPO_TOOL_ROOTS,
  SUPPORTED_TOOLS,
  type SupportedTool,
} from "./deploy-tools";
import { copyPaths } from "./selection-writer-fake";
import { TargetOperationStore } from "./target-operation";

const HARNESS = "acme/harness";
const origin = { host: "github.com", ownerRepo: HARNESS };
const target = { kind: "repo", repoPath: "/repo" } as const;

const manifest = (skills: string[]) => `name: proj
dependencies:
  apm:
    - git: ${HARNESS}
      ref: v0.6.0
      skills:
${skills.map((skill) => `        - ${skill}`).join("\n")}
`;

const lockfile = (
  release: string,
  skills: readonly string[],
  tools: readonly SupportedTool[] = SUPPORTED_TOOLS,
) => `dependencies:
- repo_url: ${HARNESS}
  host: github.com
  resolved_ref: ${release}
  package_type: apm_package
  deployed_files:
${copyPaths(skills, tools)
  .map((path) => `  - ${path}`)
  .join("\n")}
`;

function world() {
  const files = new Map<string, string>();
  const calls: { command: string; ref: string; skills?: string[] }[] = [];
  let landing: string[] | null = null;
  let skipped: string | null = null;
  let persisted: string[] | null = null;

  const fs = {
    readFile: async (path: string) => files.get(path) ?? null,
    writeFile: async (path: string, contents: string) => {
      files.set(path, contents);
    },
    stamp: async () => null,
    isFileEntry: async (path: string) => files.has(path),
  };

  const clearCopies = () => {
    for (const key of [...files.keys()]) {
      if (key.includes("/skills/")) {
        files.delete(key);
      }
    }
  };

  const install = (
    release: string,
    skills: readonly string[],
    tools: readonly SupportedTool[],
  ) => {
    const landed = landing ?? [...skills];
    clearCopies();
    for (const path of copyPaths(landed, tools)) {
      if (path !== skipped) {
        files.set(`/repo/${path}`, "content");
      }
    }
    skipped = null;
    files.set("/repo/apm.lock.yaml", lockfile(release, landed, tools));
    files.set(
      "/repo/apm.yml",
      manifest(persisted ?? unionWithManifestSkills(skills)),
    );
  };

  const unionWithManifestSkills = (skills: readonly string[]) => {
    const listed = [
      ...(files.get("/repo/apm.yml") ?? "").matchAll(/^ {8}- (.+)$/gm),
    ].map((match) => match[1] as string);
    return [...new Set([...listed, ...skills])].sort();
  };

  const apm = {
    deploySkill: async (input: {
      ref: string;
      skills?: readonly string[];
      tools?: readonly SupportedTool[];
    }) => {
      calls.push({
        command: "install",
        ref: input.ref,
        skills: [...(input.skills ?? [])],
      });
      const release = input.ref.split("#")[1] as string;
      install(release, input.skills ?? [], input.tools ?? SUPPORTED_TOOLS);
      return { ok: true as const };
    },
    removeSkill: async (input: { ref: string }) => {
      calls.push({ command: "uninstall", ref: input.ref });
      clearCopies();
      files.delete("/repo/apm.lock.yaml");
      files.delete("/repo/apm.yml");
      return { ok: true as const };
    },
  };

  const operations = new TargetOperationStore({
    store: new ConfigStore({
      platform: "linux",
      fs,
      configPath: () => "/home/.maestro/config.json",
    }),
  });

  return {
    files,
    calls,
    operations,
    landsOnly: (skills: string[]) => {
      landing = skills;
    },
    persistsSelection: (skills: string[]) => {
      persisted = skills;
    },
    skipsCopy: (tool: SupportedTool, skill: string) => {
      [skipped = null] = copyPaths([skill], [tool]);
    },
    deps: {
      fs,
      location: {
        platform: "linux" as const,
        lockfilePath: () => "/repo/apm.lock.yaml",
        manifestPath: () => "/repo/apm.yml",
        treeRoot: () => "/repo",
        toolRoots: () => REPO_TOOL_ROOTS,
      },
      apm,
      operations,
      setAside: new CopySetAside({
        fs: new InMemoryCopyTree(),
        location: {
          treeRoot: () => "/repo",
          toolRoots: () => REPO_TOOL_ROOTS,
        },
        content: { copiesOnlyInCrlf: async () => [] },
        readBack: {
          read: () => Promise.reject(new Error("readBack was reached")),
        },
      }),
    },
  };
}

const write = (over: Partial<SelectionWrite> = {}) => ({
  target,
  key: "/repo",
  kind: "deploy" as const,
  origin,
  release: "v0.6.0",
  previous: ["prototype"],
  desired: ["prototype", "review"],
  consented: [],
  ...over,
});

describe("SelectionWriter.apply", () => {
  let stage: ReturnType<typeof world>;
  const apply = (selection: SelectionWrite) =>
    new SelectionWriter(stage.deps).apply(selection);

  beforeEach(() => {
    stage = world();
    stage.files.set("/repo/apm.yml", manifest(["prototype"]));
    stage.files.set("/repo/apm.lock.yaml", lockfile("v0.6.0", ["prototype"]));
    for (const path of copyPaths(["prototype"], SUPPORTED_TOOLS)) {
      stage.files.set(`/repo/${path}`, "content");
    }
  });

  it("writes the exact selection to the manifest and installs the root ref with it", async () => {
    const result = await apply(write());

    expect(result).toEqual({ ok: true });
    expect(stage.calls).toEqual([
      {
        command: "install",
        ref: `github.com/${HARNESS}#v0.6.0`,
        skills: ["prototype", "review"],
      },
    ]);
    expect(stage.files.get("/repo/apm.yml")).toContain("- review");
  });

  it("writes a removed skill's name out of the manifest", async () => {
    stage.files.set("/repo/apm.yml", manifest(["caveman", "prototype"]));
    stage.files.set("/repo/.claude/skills/caveman/SKILL.md", "content");

    await apply(
      write({
        kind: "remove",
        previous: ["caveman", "prototype"],
        desired: ["prototype"],
      }),
    );

    expect(stage.files.get("/repo/apm.yml")).not.toContain("caveman");
    expect(stage.files.has("/repo/.claude/skills/caveman/SKILL.md")).toBe(
      false,
    );
  });

  it("lets apm create an absent Harness dependency on a first deploy", async () => {
    stage.files.delete("/repo/apm.yml");
    stage.files.delete("/repo/apm.lock.yaml");
    stage.files.delete("/repo/.claude/skills/prototype/SKILL.md");

    const result = await apply(write({ previous: [], desired: ["review"] }));

    expect(result).toEqual({ ok: true });
    expect(stage.calls).toEqual([
      {
        command: "install",
        ref: `github.com/${HARNESS}#v0.6.0`,
        skills: ["review"],
      },
    ]);
  });

  it("refuses an unrecognised manifest before any write", async () => {
    stage.files.set(
      "/repo/apm.yml",
      `dependencies:\n  apm:\n    - github.com/${HARNESS}#v0.6.0\n`,
    );

    const result = await apply(write());

    expect(result).toEqual({ ok: false, error: "manifest-not-recognised" });
    expect(stage.calls).toEqual([]);
    expect(await stage.operations.read("/repo")).toBeNull();
  });

  it("refuses a legacy per-skill entry beside the root package before any write", async () => {
    const pair = `${manifest(["prototype"])}    - ${HARNESS}/.apm/skills/tdd#v0.5.0\n`;
    stage.files.set("/repo/apm.yml", pair);

    for (const desired of [["prototype", "review"], []]) {
      const result = await apply(write({ previous: ["prototype"], desired }));

      expect(result).toEqual({ ok: false, error: "manifest-legacy-entry" });
    }
    expect(stage.calls).toEqual([]);
    expect(stage.files.get("/repo/apm.yml")).toBe(pair);
    expect(await stage.operations.read("/repo")).toBeNull();
  });

  it("removes the last skill with the named uninstall of the Harness dependency", async () => {
    const result = await apply(
      write({ kind: "remove", previous: ["prototype"], desired: [] }),
    );

    expect(result).toEqual({ ok: true });
    expect(stage.calls).toEqual([
      { command: "uninstall", ref: `github.com/${HARNESS}#v0.6.0` },
    ]);
  });

  it("persists the desired operation before the first mutation", async () => {
    let recorded: unknown = "not read";
    const apm = {
      ...stage.deps.apm,
      deploySkill: async (input: {
        ref: string;
        skills?: readonly string[];
      }) => {
        recorded = await stage.operations.read("/repo");
        return await stage.deps.apm.deploySkill(input);
      },
    };

    await new SelectionWriter({ ...stage.deps, apm }).apply(write());

    expect(recorded).toMatchObject({
      kind: "deploy",
      release: "v0.6.0",
      desired: ["prototype", "review"],
      previous: ["prototype"],
    });
  });

  it("clears the operation once disk, manifest and record agree with it", async () => {
    await apply(write());
    expect(await stage.operations.read("/repo")).toBeNull();
  });

  it("keeps the operation and reports incomplete when a skill did not land", async () => {
    stage.landsOnly(["prototype"]);

    const result = await apply(write());

    expect(result).toEqual({ ok: false, error: "apply-incomplete" });
    expect(await stage.operations.read("/repo")).toMatchObject({
      desired: ["prototype", "review"],
    });
  });

  it("keeps the operation when one targeted tool lacks a skill's copy", async () => {
    stage.skipsCopy("claude", "review");

    const result = await apply(write({ tools: ["claude", "codex"] }));

    expect(result).toEqual({ ok: false, error: "apply-incomplete" });
    expect(await stage.operations.read("/repo")).toMatchObject({
      desired: ["prototype", "review"],
    });
  });

  it("counts every tool as targeted when the write names none", async () => {
    stage.skipsCopy("codex", "review");

    const result = await apply(write());

    expect(result).toEqual({ ok: false, error: "apply-incomplete" });
  });

  it("does not wait for a copy in a tool the write did not target", async () => {
    const result = await apply(write({ tools: ["codex"] }));

    expect(result).toEqual({ ok: true });
  });

  it("keeps the operation when the record shows the tag but not the files", async () => {
    stage.landsOnly([]);

    const result = await apply(write());

    expect(result).toEqual({ ok: false, error: "apply-incomplete" });
  });

  it("keeps the operation when a removed skill's file survives", async () => {
    stage.files.set("/repo/.claude/skills/caveman/SKILL.md", "edited");
    stage.landsOnly(["prototype", "caveman"]);

    const result = await apply(
      write({
        kind: "remove",
        previous: ["caveman", "prototype"],
        desired: ["prototype"],
      }),
    );

    expect(result).toEqual({ ok: false, error: "apply-incomplete" });
  });

  it("keeps the operation when the manifest still names a removed skill", async () => {
    stage.files.set("/repo/apm.yml", manifest(["caveman", "prototype"]));
    stage.persistsSelection(["caveman", "prototype"]);

    const result = await apply(
      write({
        kind: "remove",
        previous: ["caveman", "prototype"],
        desired: ["prototype"],
      }),
    );

    expect(result).toEqual({ ok: false, error: "apply-incomplete" });
  });

  it("reports a failed install without claiming anything about disk", async () => {
    const apm = {
      ...stage.deps.apm,
      deploySkill: async () => ({
        ok: false as const,
        reason: "failed" as const,
      }),
    };

    const result = await new SelectionWriter({ ...stage.deps, apm }).apply(
      write(),
    );

    expect(result).toEqual({ ok: false, error: "apply-failed" });
    expect(await stage.operations.read("/repo")).toMatchObject({
      kind: "deploy",
    });
  });

  it("reports a timed-out install apart from a failed one, keeping the operation", async () => {
    const apm = {
      ...stage.deps.apm,
      deploySkill: async () => ({
        ok: false as const,
        reason: "timed-out" as const,
      }),
    };

    const result = await new SelectionWriter({ ...stage.deps, apm }).apply(
      write(),
    );

    expect(result).toEqual({ ok: false, error: "apply-timed-out" });
    expect(await stage.operations.read("/repo")).toMatchObject({
      kind: "deploy",
    });
  });

  it("completes a refused uninstall once disk shows the Harness gone", async () => {
    const apm = {
      ...stage.deps.apm,
      removeSkill: async (input: { ref: string }) => {
        await stage.deps.apm.removeSkill(input);
        return { ok: false as const };
      },
    };

    const result = await new SelectionWriter({ ...stage.deps, apm }).apply(
      write({ kind: "remove", previous: ["prototype"], desired: [] }),
    );

    expect(result).toEqual({ ok: true });
    expect(await stage.operations.read("/repo")).toBeNull();
  });

  it("reports a timed-out uninstall apart from a failed one", async () => {
    const apm = {
      ...stage.deps.apm,
      removeSkill: async () => ({
        ok: false as const,
        reason: "timed-out" as const,
      }),
    };

    const result = await new SelectionWriter({ ...stage.deps, apm }).apply(
      write({ kind: "remove", previous: ["caveman"], desired: [] }),
    );

    expect(result).toEqual({ ok: false, error: "apply-timed-out" });
  });

  it("passes a symlinked destination through as its own refusal", async () => {
    const apm = {
      ...stage.deps.apm,
      deploySkill: async () => ({
        ok: false as const,
        reason: "destination-symlinked" as const,
      }),
    };

    const result = await new SelectionWriter({ ...stage.deps, apm }).apply(
      write(),
    );

    expect(result).toEqual({ ok: false, error: "destination-symlinked" });
  });

  it("passes an uninstall refused through a linked folder through as its own refusal", async () => {
    const apm = {
      ...stage.deps.apm,
      removeSkill: async () => ({
        ok: false as const,
        reason: "destination-symlinked" as const,
      }),
    };

    const result = await new SelectionWriter({ ...stage.deps, apm }).apply(
      write({ kind: "remove", previous: ["caveman"], desired: [] }),
    );

    expect(result).toEqual({ ok: false, error: "destination-symlinked" });
  });
});
