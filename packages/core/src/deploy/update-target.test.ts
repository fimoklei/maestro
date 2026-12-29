import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { releaseAmong } from "../harness/latest-release.fake";
import type { HarnessTag } from "../harness/read-harness-state";
import type { HarnessSkillTree } from "../index";
import type { DeployedContentState, DeployTarget } from "./deploy-skill";
import {
  deployTargetSubtrees,
  REPO_TOOL_ROOTS,
  SUPPORTED_TOOLS,
  type SupportedTool,
} from "./deploy-tools";
import { inMemoryDeployedContent, placedOnRead } from "./deployed-content.fake";
import { InFlightLocks } from "./in-flight-locks";
import { LocalCopyGuard } from "./local-copy-guard";
import { copyPaths, selectionWorld } from "./selection-writer-fake";
import { type UpdateRunResult, UpdateTarget } from "./update-target";
import type { ReportSkillState } from "./write-report";

const REPO: DeployTarget = { kind: "repo", repoPath: "/repo" };
const GLOBAL: DeployTarget = { kind: "global" };

const tags = (...names: string[]): HarnessTag[] =>
  names.map((name) => ({ name, commit: name }));

const trees = (content: Record<string, string>): HarnessSkillTree[] =>
  Object.entries(content).map(([name, treeHash]) => ({ name, treeHash }));

const TREES: Record<string, HarnessSkillTree[]> = {
  "v0.3.2": trees({ tdd: "a", grill: "b", jobs: "c", review: "d", brief: "e" }),
  "v0.3.4": trees({
    tdd: "a2",
    grill: "b",
    jobs: "c2",
    brief: "e",
    wizard: "f",
  }),
  "v0.3.5": trees({
    tdd: "a2",
    grill: "b",
    jobs: "c2",
    brief: "e",
    wizard: "f",
  }),
};

const SELECTION = ["tdd", "grill", "jobs", "review", "brief"];

const CLEAN_COPIES = {
  findings: SELECTION.map((name) => ({
    name,
    tool: null,
    verdict: "clean" as const,
    linked: null,
    handMade: [],
  })),
  digest: null,
};

type Options = {
  selection?: readonly string[] | null;
  release?: string;
  root?: string | undefined;
  tagNames?: string[] | null;
  treesAt?: (tag: string) => HarnessSkillTree[] | null;
  origin?: { host: string; ownerRepo: string } | null;
  detected?: SupportedTool[];
  detectedAfterPreview?: SupportedTool[];
  tagsThrow?: boolean;
  canonicalPath?: (path: string) => Promise<string>;
  releasedText?: (name: string) => string;
  recordUnreadableAfterWrite?: boolean;
  registered?: boolean;
  copies?: Record<string, DeployedContentState>;
  target?: DeployTarget;
  unreadableAfter?: string;
  add?: string;
  linked?: { name: string; tool: SupportedTool };
  edited?: { name: string; tool: SupportedTool }[];
};

const HARNESS = "fimoklei/harness";
const TREE_ROOT = "/target";

function subject(options: Options = {}) {
  const world = selectionWorld({ harness: HARNESS, treeRoot: TREE_ROOT });
  if (options.selection !== null) {
    world.seed({
      release: options.release ?? "v0.3.2",
      skills: [...(options.selection ?? SELECTION)],
    });
  }
  for (const { name, tool } of options.edited ?? []) {
    world.edits(tool, name);
  }
  const locks = new InFlightLocks();
  let detections = 0;
  const copyTarget = options.target ?? REPO;
  const releasedText = options.releasedText;
  const copies = inMemoryDeployedContent(
    releasedText === undefined
      ? {}
      : {
          release: (_tag, name) => ({
            "SKILL.md": `sha256:${createHash("sha256").update(releasedText(name)).digest("hex")}`,
          }),
        },
  );
  const placed = new Set<string>();
  const onRead = placedOnRead(copies.content, (_target, name) => {
    if (placed.has(name)) {
      return false;
    }
    placed.add(name);
    copies.setCopy(copyTarget, name, options.copies?.[name] ?? "clean");
    return true;
  });
  const place = (name: string) => onRead.place(copyTarget, name);
  for (const name of Object.keys(options.copies ?? {})) {
    place(name);
  }
  if (options.linked !== undefined) {
    const { name, tool } = options.linked;
    place(name);
    const folder = `${copies.treeRoot(copyTarget)}/${deployTargetSubtrees(name, REPO_TOOL_ROOTS, [tool])[0]}`;
    copies.tree.remove(folder);
    copies.tree.symlink(folder, `/elsewhere/${name}`);
  }
  const classify = async (
    input: Omit<Parameters<typeof copies.content.classify>[0], "target">,
  ) => {
    if (world.calls.length === 0) {
      return onRead.classify({ ...input, target: copyTarget });
    }
    if (options.unreadableAfter === input.name) {
      throw new Error("EACCES: permission denied");
    }
    const written = copyPaths([input.name], input.tools ?? SUPPORTED_TOOLS);
    const present = written.filter((path) =>
      world.files.has(`${TREE_ROOT}/${path}`),
    );
    if (present.length === 0) {
      return "not-deployed" as const;
    }
    const lockfile = world.files.get(`${TREE_ROOT}/apm.lock.yaml`) ?? "";
    return present.every((path) => lockfile.includes(`  - ${path}\n`))
      ? ("clean" as const)
      : ("diverged" as const);
  };
  const update = new UpdateTarget({
    platform: "linux",
    selection: {
      apply: (input) => world.writer.apply(input),
      pending: (key) => world.writer.pending(key),
      readTarget: (target, origin) =>
        options.recordUnreadableAfterWrite && world.calls.length > 0
          ? Promise.reject(new Error("record unreadable"))
          : world.writer.readTarget(target, origin),
    },
    deployedCleanup: world.cleanup,
    deployedContent: {
      readLockfile: onRead.readLockfile,
      classify,
    },
    outcomes: {
      read: async ({ release }) => ({ release, places: [] }),
    },
    canonicalPath: options.canonicalPath ?? (async (path) => path),
    locks,
    registry: { isRegistered: async () => options.registered ?? true },
    git: {
      readSkillTreesAtTag: async (_root, tag) =>
        options.treesAt ? options.treesAt(tag) : (TREES[tag] ?? null),
    },
    latestRelease: async () => {
      if (options.tagsThrow) {
        throw new Error("git exited 128: token ghp_secret");
      }
      return releaseAmong(
        options.tagNames === null
          ? null
          : tags(...(options.tagNames ?? ["v0.3.2", "v0.3.4"])),
      );
    },
    resolveRoot: async () => ("root" in options ? options.root : "/harness"),
    harnessOrigin: async () =>
      options.origin === undefined
        ? { host: "github.com", ownerRepo: "fimoklei/harness" }
        : options.origin,
    toolPresence: {
      detectGlobalTools: async () => {
        detections += 1;
        return (
          (detections > 1 ? options.detectedAfterPreview : undefined) ??
          options.detected ?? ["claude"]
        );
      },
    },
    copyGuard: new LocalCopyGuard({
      content: {
        readLockfile: onRead.readLockfile,
        classify,
        contentDigest: async (input) => {
          place(input.name);
          return copies.content.contentDigest({ ...input, target: copyTarget });
        },
        linkedDestination: (input) =>
          copies.content.linkedDestination({ ...input, target: copyTarget }),
        handMadeFolders: (input) =>
          copies.content.handMadeFolders({ ...input, target: copyTarget }),
      },
    }),
  });
  const target = options.target ?? REPO;
  const add = options.add === undefined ? {} : { add: options.add };
  return {
    update,
    world,
    locks,
    copies,
    preview: () => update.preview({ target, ...add }),
    run: (input: {
      token: string;
      add?: string;
      confirmedCopyReceipt?: string;
    }) => update.run({ target, ...add, ...input }),
  };
}

async function previewed(options: Options = {}) {
  const result = await subject(options).preview();
  if (!result.ok) {
    throw new Error(`preview refused: ${result.error}`);
  }
  return result.preview;
}

describe("UpdateTarget.preview", () => {
  it("counts what the latest release changes, removes and leaves alone", async () => {
    const preview = await previewed();

    expect(preview.release).toBe("v0.3.2");
    expect(preview.chosenRelease).toBe("v0.3.4");
    expect(preview.counts).toStrictEqual({
      changed: 2,
      removed: 1,
      unchanged: 2,
    });
  });

  it("places every selected skill in exactly one section", async () => {
    const preview = await previewed();

    expect(preview.changed.map((row) => row.name)).toStrictEqual([
      "tdd",
      "jobs",
    ]);
    expect(preview.removed).toStrictEqual(["review"]);
    expect(preview.unchanged).toStrictEqual(["grill", "brief"]);
    expect(preview.newInRelease.map((row) => row.name)).toStrictEqual([
      "wizard",
    ]);
    expect(preview.addedByThisDeploy).toStrictEqual([]);
  });

  it("links a changed and a new skill to its folder at the chosen release", async () => {
    const preview = await previewed();

    expect(preview.changed[0]?.url).toBe(
      "https://github.com/fimoklei/harness/tree/v0.3.4/.apm/skills/tdd",
    );
    expect(preview.newInRelease[0]?.url).toBe(
      "https://github.com/fimoklei/harness/tree/v0.3.4/.apm/skills/wizard",
    );
  });

  it("lists no skill as new that the target's own release already held", async () => {
    const preview = await previewed({ selection: ["tdd", "grill"] });

    expect(preview.newInRelease.map((row) => row.name)).toStrictEqual([
      "wizard",
    ]);
  });

  it("refuses to price an update when the connected Harness has no usable origin", async () => {
    const result = await subject({ origin: null }).preview();

    expect(result).toStrictEqual({
      ok: false,
      error: "inventory-origin-unavailable",
    });
  });

  it("drops the names this release removed from the desired Selection", async () => {
    const preview = await previewed();

    expect(preview.selection.current).toStrictEqual(SELECTION);
    expect(preview.selection.desired).toStrictEqual([
      "tdd",
      "grill",
      "jobs",
      "brief",
    ]);
  });

  it("leaves an empty desired Selection when the release removes every skill", async () => {
    const preview = await previewed({ selection: ["review"] });

    expect(preview.selection.desired).toStrictEqual([]);
    expect(preview.counts).toStrictEqual({
      changed: 0,
      removed: 1,
      unchanged: 0,
    });
  });

  it("counts nothing changed when the release touches no selected skill", async () => {
    const preview = await previewed({ selection: ["grill", "brief"] });

    expect(preview.counts).toStrictEqual({
      changed: 0,
      removed: 0,
      unchanged: 2,
    });
    expect(preview.selection.desired).toStrictEqual(["grill", "brief"]);
  });

  it("offers the highest release and no other", async () => {
    const preview = await previewed({
      tagNames: ["v0.3.2", "v0.3.4", "v0.3.3", "nightly"],
    });

    expect(preview.chosenRelease).toBe("v0.3.4");
  });
});

describe("UpdateTarget.preview with a requested skill", () => {
  it("names the requested skill and adds it to the desired Selection", async () => {
    const preview = await previewed({ add: "wizard" });

    expect(preview.addedByThisDeploy).toStrictEqual([
      {
        name: "wizard",
        url: "https://github.com/fimoklei/harness/tree/v0.3.4/.apm/skills/wizard",
      },
    ]);
    expect(preview.selection.desired).toStrictEqual([
      "tdd",
      "grill",
      "jobs",
      "brief",
      "wizard",
    ]);
  });

  it("keeps the counting sentence over the Selection the target already holds", async () => {
    const preview = await previewed({ add: "wizard" });

    expect(preview.counts).toStrictEqual({
      changed: 2,
      removed: 1,
      unchanged: 2,
    });
    expect(preview.newInRelease.map((row) => row.name)).toStrictEqual([]);
  });

  it("adds nothing when the requested skill is already selected", async () => {
    const preview = await previewed({ add: "grill" });

    expect(preview.addedByThisDeploy).toStrictEqual([]);
    expect(preview.selection.desired).toStrictEqual([
      "tdd",
      "grill",
      "jobs",
      "brief",
    ]);
  });

  it("refuses a requested skill the chosen release removed", async () => {
    const result = await subject({ add: "review" }).preview();

    expect(result).toStrictEqual({ ok: false, error: "skill-not-in-release" });
  });

  it("refuses a requested skill no release holds", async () => {
    const result = await subject({ add: "nothing-here" }).preview();

    expect(result).toStrictEqual({ ok: false, error: "skill-not-in-release" });
  });

  it("asks consent for a copy in the way of the skill it would add", async () => {
    const preview = await previewed({
      add: "wizard",
      copies: { wizard: "diverged" },
    });

    expect(preview.localEdits.discard).toStrictEqual([
      { name: "wizard", tool: null },
    ]);
  });
});

describe("UpdateTarget.preview local-copy protection", () => {
  it("asks discard consent per edited copy and overwrite consent per unverified one", async () => {
    const preview = await previewed({
      copies: { tdd: "diverged", grill: "unverifiable" },
    });

    expect(preview.localEdits.discard).toStrictEqual([
      { name: "tdd", tool: null },
    ]);
    expect(preview.localEdits.unverified).toStrictEqual([
      { name: "grill", tool: null },
    ]);
    expect(preview.copyReceipt).toMatch(/^[0-9a-f]{64}$/);
  });

  it("names the tool of every copy at risk on the global target", async () => {
    const preview = await previewed({
      target: GLOBAL,
      detected: ["claude", "codex"],
      copies: { tdd: "diverged" },
    });

    expect(preview.localEdits.discard).toStrictEqual([
      { name: "tdd", tool: "claude" },
      { name: "tdd", tool: "codex" },
    ]);
  });

  it("asks for no consent when every copy is clean", async () => {
    const preview = await previewed();

    expect(preview.localEdits).toStrictEqual({ discard: [], unverified: [] });
    expect(preview.copyReceipt).toBeNull();
  });

  it("refuses rather than price an unreadable copy", async () => {
    const result = await subject({ copies: { tdd: "unreadable" } }).preview();

    expect(result).toStrictEqual({ ok: false, error: "deployed-unreadable" });
  });

  it("refuses when the deployment record cannot be read", async () => {
    const result = await subject({
      copies: { tdd: "lockfile-malformed" },
    }).preview();

    expect(result).toStrictEqual({ ok: false, error: "lockfile-malformed" });
  });
});

describe("UpdateTarget.preview copies equal to the chosen release", () => {
  it("asks no consent for an edited copy that already equals the chosen release", async () => {
    const preview = await previewed({
      copies: { tdd: "diverged" },
      releasedText: (name) => (name === "tdd" ? "tdd, edited\n" : `${name}\n`),
    });

    expect(preview.localEdits).toEqual({ discard: [], unverified: [] });
    expect(preview.copyReceipt).toBeNull();
  });
});

describe("UpdateTarget.preview refusals", () => {
  it("refuses an unregistered repository", async () => {
    const result = await subject({ registered: false }).preview();

    expect(result).toStrictEqual({ ok: false, error: "repo-not-registered" });
  });

  it("refuses a target that follows no release", async () => {
    const result = await subject({ selection: null }).preview();

    expect(result).toStrictEqual({ ok: false, error: "not-deployed" });
  });

  it("refuses a deployment record whose Harness entry names no release", async () => {
    const world = subject();
    world.world.files.set(
      `${TREE_ROOT}/apm.lock.yaml`,
      `dependencies:
- repo_url: ${HARNESS}
  host: github.com
  resolved_ref: main
  package_type: apm_package
`,
    );

    expect(await world.preview()).toStrictEqual({
      ok: false,
      error: "ref-unresolvable",
    });
  });

  it("refuses a global target no supported tool is installed for", async () => {
    const result = await subject({ target: GLOBAL, detected: [] }).preview();

    expect(result).toStrictEqual({ ok: false, error: "no-supported-tool" });
  });

  it("refuses when no Harness is connected", async () => {
    const result = await subject({ root: undefined }).preview();

    expect(result).toStrictEqual({
      ok: false,
      error: "inventory-not-configured",
    });
  });

  it("refuses when the Harness tags cannot be read", async () => {
    const result = await subject({ tagNames: null }).preview();

    expect(result).toStrictEqual({ ok: false, error: "inventory-unreadable" });
  });

  it("refuses when the Harness holds no release to move to", async () => {
    const result = await subject({ tagNames: ["nightly"] }).preview();

    expect(result).toStrictEqual({ ok: false, error: "no-published-tag" });
  });

  it("refuses rather than guess when a release tree cannot be read", async () => {
    const result = await subject({
      treesAt: (tag) => (tag === "v0.3.4" ? null : (TREES[tag] ?? null)),
    }).preview();

    expect(result).toStrictEqual({ ok: false, error: "inventory-unreadable" });
  });
});

describe("UpdateTarget.preview linked skill folders", () => {
  it("refuses a global update when a selected skill's folder in a detected tool is a link", async () => {
    const result = await subject({
      target: GLOBAL,
      detected: ["claude", "codex"],
      linked: {
        name: "tdd",
        tool: "claude",
      },
    }).preview();

    expect(result).toStrictEqual({
      ok: false,
      error: "destination-symlinked",
      linked: { kind: "skill-folder", path: "/home/fake/.claude/skills/tdd" },
    });
  });

  it("refuses a repo update when a selected skill's folder in any tool is a link", async () => {
    const result = await subject({
      linked: {
        name: "jobs",
        tool: "codex",
      },
    }).preview();

    expect(result).toStrictEqual({
      ok: false,
      error: "destination-symlinked",
      linked: { kind: "skill-folder", path: "/repo/.agents/skills/jobs" },
    });
  });

  it("refuses when the skill it would add sits behind a link", async () => {
    const result = await subject({
      add: "wizard",
      linked: {
        name: "wizard",
        tool: "claude",
      },
    }).preview();

    expect(result).toStrictEqual({
      ok: false,
      error: "destination-symlinked",
      linked: { kind: "skill-folder", path: "/repo/.claude/skills/wizard" },
    });
  });

  it("prices a global update whose only link sits in a tool it does not target", async () => {
    const result = await subject({
      target: GLOBAL,
      detected: ["claude"],
      linked: { name: "tdd", tool: "codex" },
    }).preview();

    expect(result.ok).toBe(true);
  });
});

describe("UpdateTarget preflight token", () => {
  it("proves the priced update it was minted for", async () => {
    const { update, preview } = subject();
    const answer = await preview();
    if (!answer.ok) {
      throw new Error("preview refused");
    }

    expect(
      update.accepts(
        {
          target: REPO,
          chosenRelease: "v0.3.4",
          current: SELECTION,
          desired: ["tdd", "grill", "jobs", "brief"],
          tools: [],
          copies: CLEAN_COPIES,
        },
        answer.preview.token,
      ),
    ).toBe(true);
  });

  it("retires when the chosen release, either Selection or the tools change", async () => {
    const { update, preview } = subject();
    const answer = await preview();
    if (!answer.ok) {
      throw new Error("preview refused");
    }
    const scope = {
      target: REPO,
      chosenRelease: "v0.3.4",
      current: SELECTION,
      desired: ["tdd", "grill", "jobs", "brief"],
      tools: [],
      copies: CLEAN_COPIES,
    };
    const token = answer.preview.token;

    expect(update.accepts({ ...scope, chosenRelease: "v0.3.5" }, token)).toBe(
      false,
    );
    expect(update.accepts({ ...scope, current: ["tdd"] }, token)).toBe(false);
    expect(update.accepts({ ...scope, desired: ["tdd"] }, token)).toBe(false);
    expect(update.accepts({ ...scope, tools: ["claude"] }, token)).toBe(false);
    expect(update.accepts({ ...scope, target: GLOBAL }, token)).toBe(false);
  });

  it("refuses the confirm when a blocked copy was edited again after pricing", async () => {
    const { preview, run, copies } = subject({
      copies: { tdd: "diverged" },
    });
    const answer = await preview();
    if (!answer.ok) {
      throw new Error("preview refused");
    }
    const receipt = answer.preview.copyReceipt ?? undefined;

    copies.editFile(
      `${REPO.repoPath}/.claude/skills/tdd/SKILL.md`,
      "second edit\n",
    );
    await expect(
      run({ token: answer.preview.token, confirmedCopyReceipt: receipt }),
    ).resolves.toMatchObject({ ok: false, error: "status-out-of-date" });
  });

  it("retires when the content it priced changed", async () => {
    const { update, preview } = subject({ copies: { tdd: "diverged" } });
    const answer = await preview();
    if (!answer.ok) {
      throw new Error("preview refused");
    }

    expect(
      update.accepts(
        {
          target: REPO,
          chosenRelease: "v0.3.4",
          current: SELECTION,
          desired: ["tdd", "grill", "jobs", "brief"],
          tools: [],
          copies: CLEAN_COPIES,
        },
        answer.preview.token,
      ),
    ).toBe(false);
  });

  it("refuses a token nobody minted", async () => {
    const { update } = subject();

    expect(
      update.accepts(
        {
          target: REPO,
          chosenRelease: "v0.3.4",
          current: SELECTION,
          desired: SELECTION,
          tools: [],
          copies: CLEAN_COPIES,
        },
        "0".repeat(64),
      ),
    ).toBe(false);
  });
});

const everyTool = (name: string, state: ReportSkillState) =>
  (["claude", "codex"] as const).map((tool) => ({ name, tool, state }));

const rowsOf = (result: UpdateRunResult) => {
  const places = result.report?.places ?? [];
  const names = [
    ...new Set(places.flatMap((place) => place.skills.map((s) => s.name))),
  ];
  return names.flatMap((name) =>
    places.flatMap((place) =>
      place.skills
        .filter((skill) => skill.name === name)
        .map((skill) => ({ name, tool: place.tool, state: skill.state })),
    ),
  );
};

async function confirmed(options: Options = {}) {
  const running = subject(options);
  const answer = await running.preview();
  if (!answer.ok) {
    throw new Error(`preview refused: ${answer.error}`);
  }
  return { ...running, token: answer.preview.token, preview: answer.preview };
}

describe("UpdateTarget.run", () => {
  it("moves the whole Selection to the chosen release and states one outcome per skill", async () => {
    const running = await confirmed();

    const result = await running.run({ token: running.token });

    expect(result).toMatchObject({
      ok: true,
      release: "v0.3.4",
      report: { release: "v0.3.4" },
    });
    expect(rowsOf(result)).toStrictEqual([
      ...everyTool("tdd", "written"),
      ...everyTool("grill", "written"),
      ...everyTool("jobs", "written"),
      ...everyTool("review", "removed"),
      ...everyTool("brief", "written"),
    ]);
    expect(running.world.files.get("/target/apm.yml")).toContain("- brief");
    expect(running.world.files.get("/target/apm.yml")).not.toContain("review");
  });

  it("refuses before any write when the manifest holds a legacy per-skill entry beside the root package", async () => {
    const running = await confirmed();
    const before = running.world.addsLegacyEntry();

    const result = await running.run({ token: running.token });

    expect(result).toEqual({ ok: false, error: "manifest-legacy-entry" });
    expect(running.world.calls).toEqual([]);
    expect(running.world.files.get("/target/apm.yml")).toBe(before);
  });

  it("refuses an unrecognised manifest before any write and sends no report", async () => {
    const running = await confirmed();
    const before = `dependencies:\n  apm:\n    - github.com/${HARNESS}#v0.3.2\n`;
    running.world.files.set("/target/apm.yml", before);

    const result = await running.run({ token: running.token });

    expect(result).toEqual({ ok: false, error: "manifest-not-recognised" });
    expect(running.world.calls).toEqual([]);
    expect(running.world.files.get("/target/apm.yml")).toBe(before);
  });

  it("writes every detected tool of the global target", async () => {
    const running = await confirmed({
      target: GLOBAL,
      detected: ["claude", "codex"],
    });

    const result = await running.run({ token: running.token });

    expect(result.ok).toBe(true);
    expect(running.world.calls[0]?.tools).toStrictEqual(["claude", "codex"]);
  });

  it("completes a Global update while an undetected tool's folder keeps a skill the release dropped", async () => {
    const running = await confirmed({ target: GLOBAL, detected: ["claude"] });

    const result = await running.run({ token: running.token });

    expect(result.ok).toBe(true);
    expect(
      running.world.files.has("/target/.agents/skills/review/SKILL.md"),
    ).toBe(true);
    expect(await running.world.operations.read("global")).toBeNull();
  });

  it("stays incomplete when one tool lacks a copy", async () => {
    const running = await confirmed({
      target: GLOBAL,
      detected: ["claude", "codex"],
    });
    running.world.skipsCopy("claude", "tdd");

    const result = await running.run({ token: running.token });

    expect(result.ok ? null : result.error).toBe("update-incomplete");
    expect(await running.world.operations.read("global")).toMatchObject({
      kind: "update",
      release: "v0.3.4",
    });
  });

  it("names the missing copy per tool on a repository too", async () => {
    const running = await confirmed();
    running.world.skipsCopy("codex", "tdd");

    const result = await running.run({ token: running.token });

    expect(result.ok ? null : result.error).toBe("update-incomplete");
    expect(result.ok ? [] : rowsOf(result).slice(0, 2)).toStrictEqual([
      { name: "tdd", tool: "claude", state: "written" },
      { name: "tdd", tool: "codex", state: "missing" },
    ]);
  });

  it("ends Empty through the named uninstall when the release removes every selected skill", async () => {
    const running = await confirmed({
      selection: ["review"],
      treesAt: (tag) => (tag === "v0.3.2" ? (TREES["v0.3.2"] ?? []) : []),
    });

    const result = await running.run({ token: running.token });

    expect(result).toMatchObject({ ok: true, release: "v0.3.4" });
    expect(rowsOf(result)).toStrictEqual(everyTool("review", "removed"));
    expect(running.world.calls.map((call) => call.command)).toStrictEqual([
      "uninstall",
    ]);
  });

  it("reports a dropped skill the install left on disk as not removed", async () => {
    const running = await confirmed();
    running.world.landsOnly(["tdd", "grill", "jobs", "review", "brief"]);

    const result = await running.run({ token: running.token });

    expect(rowsOf(result)).toEqual(
      expect.arrayContaining(everyTool("review", "not-removed")),
    );
  });

  it("keeps the operation and states what did not land when the install is partial", async () => {
    const running = await confirmed();
    running.world.landsOnly(["tdd"]);

    const result = await running.run({ token: running.token });

    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.error).toBe("update-incomplete");
    expect(result.ok ? [] : rowsOf(result)).toStrictEqual([
      ...everyTool("tdd", "written"),
      ...everyTool("grill", "missing"),
      ...everyTool("jobs", "missing"),
      ...everyTool("review", "removed"),
      ...everyTool("brief", "missing"),
    ]);
    expect(await running.world.operations.read("/repo")).toMatchObject({
      kind: "update",
      release: "v0.3.4",
      desired: ["tdd", "grill", "jobs", "brief"],
    });
  });

  it("reports a timed-out install as a timed-out update", async () => {
    const running = await confirmed();
    running.world.refuseWith({ ok: false, reason: "timed-out" });

    const result = await running.run({ token: running.token });

    expect(result.ok ? null : result.error).toBe("update-timed-out");
  });

  it("claims no skill moved while the record still names the old release", async () => {
    const running = await confirmed();
    running.world.refuseWith({ ok: false, reason: "failed" });

    const result = await running.run({ token: running.token });

    expect(result.ok).toBe(false);
    expect(result.ok ? [] : rowsOf(result)).toContainEqual({
      name: "tdd",
      tool: "claude",
      state: "not-updated",
    });
  });

  it("claims no skill moved when the record cannot be read back", async () => {
    const running = await confirmed({ recordUnreadableAfterWrite: true });

    const result = await running.run({ token: running.token });

    expect(rowsOf(result)).toContainEqual({
      name: "tdd",
      tool: "claude",
      state: "not-confirmed",
    });
  });

  it("claims nothing about a copy it could not read back", async () => {
    const running = await confirmed({ unreadableAfter: "grill" });

    const result = await running.run({ token: running.token });

    expect(result.ok ? rowsOf(result) : []).toContainEqual({
      name: "grill",
      tool: "claude",
      state: "not-confirmed",
    });
  });

  it("refuses a token minted before a newer release appeared", async () => {
    const options: Options = {};
    const running = await confirmed(options);
    options.tagNames = ["v0.3.2", "v0.3.4", "v0.3.5"];

    const result = await running.run({ token: running.token });

    expect(result.ok ? null : result.error).toBe("status-out-of-date");
    expect(running.world.calls).toStrictEqual([]);
  });

  it("refuses a token minted before the copy on disk changed", async () => {
    const running = await confirmed();
    running.copies.editFile(
      `${REPO.repoPath}/.claude/skills/tdd/SKILL.md`,
      "edited\n",
    );

    const result = await running.run({ token: running.token });

    expect(result.ok ? null : result.error).toBe("status-out-of-date");
    expect(running.world.calls).toStrictEqual([]);
  });

  it("refuses over local edits in a skill that stays, before apm.yml or the record change", async () => {
    const running = await confirmed({ copies: { grill: "diverged" } });
    const manifest = running.world.files.get(`${TREE_ROOT}/apm.yml`);

    const result = await running.run({ token: running.token });

    expect(result).toMatchObject({
      ok: false,
      error: "deployed-diverged-from-lock",
    });
    expect(running.world.calls).toStrictEqual([]);
    expect(running.world.files.get(`${TREE_ROOT}/apm.yml`)).toBe(manifest);
    expect(await running.world.operations.read("/repo")).toBeNull();
  });

  it("asks for consent before it overwrites an edited copy, and takes it once", async () => {
    const running = await confirmed({ copies: { tdd: "diverged" } });

    const refused = await running.run({ token: running.token });
    expect(refused.ok ? null : refused.error).toBe(
      "deployed-diverged-from-lock",
    );
    expect(running.world.calls).toStrictEqual([]);

    const receipt = refused.ok ? undefined : refused.copyReceipt;
    const result = await running.run({
      token: running.token,
      confirmedCopyReceipt: receipt,
    });
    expect(result.ok).toBe(true);
  });

  it("discards an edited copy of a skill the release drops once consented, and finishes", async () => {
    const running = await confirmed({
      copies: { review: "diverged" },
      edited: [{ name: "review", tool: "claude" }],
    });
    expect(running.preview.localEdits.discard).toStrictEqual([
      { name: "review", tool: null },
    ]);
    const refused = await running.run({ token: running.token });

    const result = await running.run({
      token: running.token,
      confirmedCopyReceipt: refused.ok ? undefined : refused.copyReceipt,
    });

    expect(result.ok).toBe(true);
    expect(result.ok ? rowsOf(result) : []).toContainEqual({
      name: "review",
      tool: "claude",
      state: "removed",
    });
    expect(
      running.world.files.has("/target/.claude/skills/review/SKILL.md"),
    ).toBe(false);
    expect(await running.world.operations.read("/repo")).toBeNull();
  });

  it("discards a dropped copy only in the tools the update covers", async () => {
    const running = await confirmed({
      target: GLOBAL,
      detected: ["claude"],
      copies: { review: "diverged" },
      edited: [
        { name: "review", tool: "claude" },
        { name: "review", tool: "codex" },
      ],
    });
    const refused = await running.run({ token: running.token });

    await running.run({
      token: running.token,
      confirmedCopyReceipt: refused.ok ? undefined : refused.copyReceipt,
    });

    expect(
      running.world.files.has("/target/.claude/skills/review/SKILL.md"),
    ).toBe(false);
    expect(
      running.world.files.has("/target/.agents/skills/review/SKILL.md"),
    ).toBe(true);
  });

  it("deletes no dropped copy without consent", async () => {
    const running = await confirmed({
      copies: { review: "diverged" },
      edited: [{ name: "review", tool: "claude" }],
    });

    const refused = await running.run({ token: running.token });

    expect(refused.ok ? null : refused.error).toBe(
      "deployed-diverged-from-lock",
    );
    expect(
      running.world.files.has("/target/.claude/skills/review/SKILL.md"),
    ).toBe(true);
  });

  it("leaves an edited copy the release keeps to apm, even when the install fails", async () => {
    const running = await confirmed({
      copies: { tdd: "diverged", review: "diverged" },
      edited: [{ name: "tdd", tool: "claude" }],
    });
    const refused = await running.run({ token: running.token });
    running.world.refuseWith({ ok: false, reason: "failed" });

    await running.run({
      token: running.token,
      confirmedCopyReceipt: refused.ok ? undefined : refused.copyReceipt,
    });

    expect(running.world.files.has("/target/.claude/skills/tdd/SKILL.md")).toBe(
      true,
    );
    expect(
      running.world.files.has("/target/.claude/skills/review/SKILL.md"),
    ).toBe(false);
  });

  it("writes nothing when a selected skill's folder became a link after the preview", async () => {
    const running = await confirmed({ target: GLOBAL });
    running.copies.tree.remove("/home/fake/.claude/skills/grill");
    running.copies.tree.symlink(
      "/home/fake/.claude/skills/grill",
      "/elsewhere/grill",
    );

    const result = await running.run({ token: running.token });

    expect(result).toStrictEqual({
      ok: false,
      error: "destination-symlinked",
      linked: { kind: "skill-folder", path: "/home/fake/.claude/skills/grill" },
    });
    expect(running.world.calls).toStrictEqual([]);
  });

  it("writes nothing when the preflight refuses", async () => {
    const running = await confirmed();

    const result = await subject({ registered: false }).run({
      token: running.token,
    });

    expect(result.ok ? null : result.error).toBe("repo-not-registered");
    expect(running.world.calls).toStrictEqual([]);
  });

  it("refuses while an earlier change on the target has not finished", async () => {
    const running = await confirmed();
    await running.world.operations.begin({
      key: "/repo",
      target: REPO,
      harness: HARNESS,
      kind: "deploy",
      release: "v0.3.2",
      previous: [],
      desired: ["tdd"],
      tools: null,
    });

    const result = await running.run({ token: running.token });

    expect(result.ok ? null : result.error).toBe("operation-unfinished");
    expect(running.world.calls).toStrictEqual([]);
  });

  it("adopts the release and adds the requested skill in one act", async () => {
    const running = await confirmed({ add: "wizard" });

    const result = await running.run({ token: running.token, add: "wizard" });

    expect(result).toMatchObject({ ok: true, release: "v0.3.4" });
    expect(rowsOf(result)).toStrictEqual([
      ...everyTool("tdd", "written"),
      ...everyTool("grill", "written"),
      ...everyTool("jobs", "written"),
      ...everyTool("review", "removed"),
      ...everyTool("brief", "written"),
      ...everyTool("wizard", "written"),
    ]);
    expect(running.world.calls[0]?.skills).toContain("wizard");
    expect(running.world.files.get("/target/apm.yml")).toContain("- wizard");
  });

  it("refuses to add a skill while a write is running on the same target", async () => {
    const running = await confirmed({ add: "wizard" });

    const held = await running.locks.run("/repo", async () =>
      running.run({ token: running.token, add: "wizard" }),
    );

    expect(held.ok ? (held.value.ok ? null : held.value.error) : null).toBe(
      "update-in-progress",
    );
  });

  it("refuses a token minted without the requested skill", async () => {
    const running = await confirmed();

    const result = await running.run({ token: running.token, add: "wizard" });

    expect(result.ok ? null : result.error).toBe("status-out-of-date");
    expect(running.world.calls).toStrictEqual([]);
  });

  it("refuses a requested skill the chosen release does not hold, writing nothing", async () => {
    const running = await confirmed({ add: "wizard" });

    const result = await running.run({ token: running.token, add: "review" });

    expect(result.ok ? null : result.error).toBe("skill-not-in-release");
    expect(running.world.calls).toStrictEqual([]);
  });

  it("asks consent through this entrance too before it overwrites an edited copy", async () => {
    const running = await confirmed({
      add: "wizard",
      copies: { wizard: "diverged" },
    });

    const refused = await running.run({ token: running.token, add: "wizard" });
    expect(refused.ok ? null : refused.error).toBe(
      "deployed-diverged-from-lock",
    );
    expect(running.world.calls).toStrictEqual([]);

    const result = await running.run({
      token: running.token,
      add: "wizard",
      ...(refused.ok ? {} : { confirmedCopyReceipt: refused.copyReceipt }),
    });
    expect(result.ok).toBe(true);
  });

  it("accepts its token when the tool probe answers in another order", async () => {
    const running = await confirmed({
      target: GLOBAL,
      detected: ["claude", "codex"],
      detectedAfterPreview: ["codex", "claude"],
    });

    expect(await running.run({ token: running.token })).toMatchObject({
      ok: true,
    });
  });

  it("answers a failed update with no word of the error it caught", async () => {
    const running = subject({ tagsThrow: true });

    expect(await running.run({ token: "0".repeat(64) })).toStrictEqual({
      ok: false,
      error: "update-failed",
    });
  });

  it("prices an update while a write holds the target's lock", async () => {
    const running = subject();
    void running.locks.run("/repo", () => new Promise<void>(() => undefined));

    expect(await running.preview()).toMatchObject({ ok: true });
  });

  it("locks on the canonical path, so a symlinked spelling cannot sidestep it", async () => {
    const running = await confirmed({
      canonicalPath: async () => "/real/repo",
    });
    void running.locks.run(
      "/real/repo",
      () => new Promise<void>(() => undefined),
    );

    expect(await running.run({ token: running.token })).toStrictEqual({
      ok: false,
      error: "update-in-progress",
    });
  });

  it("refuses a second write while one is running on the same target", async () => {
    const running = await confirmed();

    const held = await running.locks.run("/repo", async () =>
      running.run({ token: running.token }),
    );

    expect(held.ok ? (held.value.ok ? null : held.value.error) : null).toBe(
      "update-in-progress",
    );
  });
});
