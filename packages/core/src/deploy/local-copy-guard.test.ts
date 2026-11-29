import { describe, expect, it } from "vitest";
import type { DeployedContentState, DeployTarget } from "./deploy-skill";
import type { SupportedTool } from "./deploy-tools";
import {
  deployedCopies,
  inMemoryDeployedContent,
  placedOnRead,
} from "./deployed-content.fake";
import { LocalCopyGuard } from "./local-copy-guard";

const repo: DeployTarget = { kind: "repo", repoPath: "/repo" };
const globalTarget: DeployTarget = { kind: "global" };

const TOOL_DIR = { claude: ".claude/skills", codex: ".agents/skills" };

function guardOver(
  states: Record<string, DeployedContentState | "throws">,
  fallback: DeployedContentState = "clean",
) {
  const calls: { name: string; tools?: readonly SupportedTool[] }[] = [];
  const fake = inMemoryDeployedContent();
  const placed = new Set<string>();
  const place = (target: DeployTarget, name: string) => {
    const where = `${fake.treeRoot(target)}/${name}`;
    if (placed.has(where)) {
      return false;
    }
    placed.add(where);
    const base = states[`${name}:`] ?? fallback;
    fake.setCopy(target, name, base === "throws" ? "clean" : base);
    for (const tool of ["claude", "codex"] as const) {
      if (states[`${name}:${tool}`] === "diverged") {
        fake.editFile(
          `${fake.treeRoot(target)}/${TOOL_DIR[tool]}/${name}/SKILL.md`,
          "edited\n",
        );
      }
    }
    return true;
  };
  const onRead = placedOnRead(fake.content, place);
  const guard = new LocalCopyGuard({
    content: {
      readLockfile: onRead.readLockfile,
      classify: async (input) => {
        calls.push({ name: input.name, tools: input.tools });
        if (states[`${input.name}:${input.tools?.[0] ?? ""}`] === "throws") {
          throw new Error("unreadable");
        }
        return onRead.classify(input);
      },
      contentDigest: async (input) => {
        onRead.place(input.target, input.name);
        return fake.content.contentDigest(input);
      },
      linkedDestination: async (input) => {
        onRead.place(input.target, input.name);
        return fake.content.linkedDestination(input);
      },
      handMadeFolders: async (input) => {
        onRead.place(input.target, input.name);
        return fake.content.handMadeFolders(input);
      },
    },
  });
  return { guard, calls, fake };
}

describe("LocalCopyGuard", () => {
  it("blocks a copy whose edits the Working harness holds, as Local edits, on every write", async () => {
    const fake = inMemoryDeployedContent({ workingHarness: "/harness" });
    fake.setCopy(repo, "tdd", "diverged");
    fake.tree.write("/harness/.apm/skills/tdd/SKILL.md", "tdd, edited\n");
    const guard = new LocalCopyGuard({ content: fake.content });

    for (const write of ["deploy", "update", "remove"] as const) {
      const scope = { write, target: repo };
      const check = await guard.check({ ...scope, names: ["tdd"] });
      const refused = guard.admits(scope, check);

      expect(refused.ok || refused.blocked).toBe("local-edits");
    }
  });

  it("admits a write over copies that are all clean", async () => {
    const { guard } = guardOver({});
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd", "grill"] });

    expect(check.findings).toEqual([
      { name: "tdd", tool: null, verdict: "clean", linked: null, handMade: [] },
      {
        name: "grill",
        tool: null,
        verdict: "clean",
        linked: null,
        handMade: [],
      },
    ]);
    expect(guard.admits(scope, check)).toEqual({ ok: true });
  });

  it("reads a copy with nothing on disk as clean", async () => {
    const { guard } = guardOver({ "tdd:": "not-deployed" });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    expect(guard.admits(scope, check)).toEqual({ ok: true });
  });

  it("blocks a locally edited copy until its own receipt comes back", async () => {
    const { guard } = guardOver({ "tdd:": "diverged" });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    const refused = guard.admits(scope, check);
    expect(refused.ok).toBe(false);
    if (refused.ok) {
      return;
    }
    expect(refused.blocked).toBe("local-edits");
    expect(refused.receipt).toMatch(/^[0-9a-f]{64}$/);
    expect(guard.admits(scope, check, refused.receipt ?? undefined)).toEqual({
      ok: true,
    });
  });

  it("blocks a copy with no recorded hashes as unverified", async () => {
    const { guard } = guardOver({ "tdd:": "unverifiable" });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    const refused = guard.admits(scope, check);
    expect(refused.ok).toBe(false);
    if (refused.ok) {
      return;
    }
    expect(refused.blocked).toBe("unverified");
    expect(guard.admits(scope, check, refused.receipt ?? undefined)).toEqual({
      ok: true,
    });
  });

  it("refuses a receipt once the content behind it changed", async () => {
    const { guard, fake } = guardOver({ "tdd:": "unverifiable" });
    const scope = { write: "deploy", target: repo } as const;
    const priced = await guard.check({ ...scope, names: ["tdd"] });
    const receipt = guard.receipt(scope, priced);

    fake.editFile("/repo/.claude/skills/tdd/SKILL.md", "edited\n");
    const fresh = await guard.check({ ...scope, names: ["tdd"] });
    expect(guard.admits(scope, fresh, receipt).ok).toBe(false);
    expect(guard.admits(scope, priced, receipt).ok).toBe(true);
  });

  it("refuses a receipt once the same verdict covers different content", async () => {
    const { guard, fake } = guardOver({ "tdd:": "diverged" });
    const scope = { write: "deploy", target: repo } as const;
    const priced = await guard.check({ ...scope, names: ["tdd"] });
    const receipt = guard.receipt(scope, priced);

    fake.editFile("/repo/.claude/skills/tdd/SKILL.md", "second edit\n");
    const fresh = await guard.check({ ...scope, names: ["tdd"] });
    expect(fresh.findings).toEqual(priced.findings);
    expect(guard.admits(scope, fresh, receipt).ok).toBe(false);
  });

  it("refuses a receipt once a copy's verdict changed over the same bytes", async () => {
    const { guard } = guardOver({ "tdd:": "diverged" });
    const scope = { write: "deploy", target: repo } as const;
    const priced = await guard.check({ ...scope, names: ["tdd"] });
    const reclassified = {
      ...priced,
      findings: priced.findings.map((f) => ({
        ...f,
        verdict: "unverified" as const,
      })),
    };

    expect(
      guard.admits(scope, reclassified, guard.receipt(scope, priced)).ok,
    ).toBe(false);
  });

  it("refuses a receipt minted for another write", async () => {
    const { guard } = guardOver({ "tdd:": "diverged" });
    const deploy = { write: "deploy", target: repo } as const;
    const remove = { write: "remove", target: repo } as const;
    const check = await guard.check({ ...deploy, names: ["tdd"] });

    expect(guard.admits(remove, check, guard.receipt(deploy, check)).ok).toBe(
      false,
    );
  });

  it("refuses a receipt minted for another skill", async () => {
    const { guard } = guardOver({ "tdd:": "diverged", "grill:": "diverged" });
    const scope = { write: "deploy", target: repo } as const;
    const tdd = await guard.check({ ...scope, names: ["tdd"] });
    const grill = await guard.check({ ...scope, names: ["grill"] });

    expect(guard.admits(scope, grill, guard.receipt(scope, tdd)).ok).toBe(
      false,
    );
  });

  it("refuses a receipt minted for another target", async () => {
    const { guard } = guardOver({ "tdd:": "diverged" });
    const here = { write: "deploy", target: repo } as const;
    const elsewhere = {
      write: "deploy",
      target: { kind: "repo", repoPath: "/other" },
    } as const;
    const check = await guard.check({ ...here, names: ["tdd"] });

    expect(guard.admits(elsewhere, check, guard.receipt(here, check)).ok).toBe(
      false,
    );
  });

  it("blocks an unreadable copy with no receipt to get past it", async () => {
    const { guard } = guardOver({ "tdd:": "unreadable" });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    const refused = guard.admits(scope, check);
    expect(refused).toEqual({
      ok: false,
      blocked: "unreadable",
      check,
      receipt: null,
    });
  });

  it("blocks a malformed lockfile with no receipt to get past it", async () => {
    const { guard } = guardOver({ "tdd:": "lockfile-malformed" });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    expect(guard.admits(scope, check).ok).toBe(false);
    if (guard.admits(scope, check).ok) {
      return;
    }
    expect(guard.admits(scope, check)).toMatchObject({
      blocked: "lockfile-malformed",
      receipt: null,
    });
  });

  it("reads a check that threw as unreadable, never as a clean copy", async () => {
    const { guard } = guardOver({ "tdd:": "throws" });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    expect(check.findings).toEqual([
      {
        name: "tdd",
        tool: null,
        verdict: "unreadable",
        linked: null,
        handMade: [],
      },
    ]);
  });

  it("lets an unreadable copy outrank an edited one in the same check", async () => {
    const { guard } = guardOver({
      "tdd:": "diverged",
      "grill:": "unreadable",
    });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd", "grill"] });

    expect(guard.admits(scope, check)).toMatchObject({
      blocked: "unreadable",
      receipt: null,
    });
  });

  it("asks once per tool so consent covers every copy at risk", async () => {
    const { guard, calls } = guardOver({ "tdd:codex": "diverged" });
    const scope = { write: "deploy", target: globalTarget } as const;
    const check = await guard.check({
      ...scope,
      names: ["tdd"],
      tools: ["claude", "codex"],
    });

    expect(calls).toEqual([
      { name: "tdd", tools: ["claude"] },
      { name: "tdd", tools: ["codex"] },
    ]);
    expect(check.findings).toEqual([
      {
        name: "tdd",
        tool: "claude",
        verdict: "clean",
        linked: null,
        handMade: [],
      },
      {
        name: "tdd",
        tool: "codex",
        verdict: "local-edits",
        linked: null,
        handMade: [],
      },
    ]);
    const refused = guard.admits(scope, check);
    expect(refused.ok).toBe(false);
  });

  it("refuses a receipt that covered fewer tools than the write touches", async () => {
    const { guard } = guardOver({
      "tdd:claude": "diverged",
      "tdd:codex": "diverged",
    });
    const scope = { write: "deploy", target: globalTarget } as const;
    const oneTool = await guard.check({
      ...scope,
      names: ["tdd"],
      tools: ["claude"],
    });
    const bothTools = await guard.check({
      ...scope,
      names: ["tdd"],
      tools: ["claude", "codex"],
    });

    expect(
      guard.admits(scope, bothTools, guard.receipt(scope, oneTool)).ok,
    ).toBe(false);
  });

  it("passes the chosen release to the classifier, so an equal copy can pass", async () => {
    const releases: (string | undefined)[] = [];
    const copy = deployedCopies([
      { target: repo, name: "tdd", state: "clean" },
    ]);
    const guard = new LocalCopyGuard({
      content: {
        readLockfile: (target) => copy.content.readLockfile(target),
        classify: async (input) => {
          releases.push(input.release);
          return copy.content.classify(input);
        },
        contentDigest: async (input) => copy.content.contentDigest(input),
        linkedDestination: async (input) =>
          copy.content.linkedDestination(input),
        handMadeFolders: async (input) => copy.content.handMadeFolders(input),
      },
    });

    await guard.check({
      write: "deploy",
      target: repo,
      names: ["tdd"],
      release: "v0.3.4",
    });
    expect(releases).toEqual(["v0.3.4"]);
  });

  it("names the linked skill folder of each copy it checks", async () => {
    const copies = deployedCopies([
      { target: globalTarget, name: "tdd", state: { codex: "not-deployed" } },
      { target: globalTarget, name: "grill", state: "clean" },
    ]);
    copies.tree.symlink("/home/fake/.agents/skills/tdd", "/elsewhere/tdd");
    const guard = new LocalCopyGuard({ content: copies.content });
    const check = await guard.check({
      write: "update",
      target: globalTarget,
      names: ["tdd", "grill"],
      tools: ["claude", "codex"],
    });

    expect(
      check.findings.map(({ name, tool, linked }) => ({ name, tool, linked })),
    ).toEqual([
      { name: "tdd", tool: "claude", linked: null },
      {
        name: "tdd",
        tool: "codex",
        linked: {
          kind: "skill-folder",
          path: "/home/fake/.agents/skills/tdd",
        },
      },
      { name: "grill", tool: "claude", linked: null },
      { name: "grill", tool: "codex", linked: null },
    ]);
  });

  it("refuses a write through a linked skill folder, naming it", async () => {
    const copies = deployedCopies([
      { target: repo, name: "tdd", state: "clean" },
    ]);
    copies.tree.remove("/repo/.claude/skills/tdd");
    copies.tree.symlink("/repo/.claude/skills/tdd", "/elsewhere/tdd");
    const guard = new LocalCopyGuard({ content: copies.content });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    expect(guard.admits(scope, check)).toMatchObject({
      ok: false,
      blocked: "linked",
      linked: { kind: "skill-folder", path: "/repo/.claude/skills/tdd" },
      receipt: null,
    });
  });

  it("refuses a write through a linked tool folder before any consent, and names the folder", async () => {
    const copies = deployedCopies([
      { target: globalTarget, name: "tdd", state: "diverged" },
    ]);
    copies.tree.remove("/home/fake/.claude/skills/tdd");
    copies.tree.symlink("/home/fake/.claude/skills/tdd", "/elsewhere/tdd");
    copies.tree.remove("/home/fake/.agents/skills");
    copies.tree.symlink("/home/fake/.agents/skills", "/elsewhere/skills");
    const guard = new LocalCopyGuard({ content: copies.content });
    const scope = { write: "remove", target: globalTarget } as const;
    const check = await guard.check({
      ...scope,
      names: ["tdd"],
      tools: ["claude", "codex"],
    });

    expect(guard.admits(scope, check, guard.receipt(scope, check))).toEqual({
      ok: false,
      blocked: "linked",
      linked: { kind: "tool-folder", path: "/home/fake/.agents/skills" },
      check,
      receipt: null,
    });
  });

  it("refuses every hand-made skill folder before any consent, naming each one", async () => {
    const copies = deployedCopies([
      {
        target: repo,
        name: "tdd",
        state: { claude: "clean", codex: "not-deployed" },
      },
      { target: repo, name: "grill", state: "not-deployed" },
    ]);
    copies.tree.write("/repo/.agents/skills/tdd/SKILL.md", "local\n");
    copies.tree.write("/repo/.claude/skills/grill/SKILL.md", "local\n");
    const guard = new LocalCopyGuard({ content: copies.content });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({
      ...scope,
      names: ["tdd", "grill"],
      tools: ["claude", "codex"],
    });

    expect(guard.admits(scope, check, guard.receipt(scope, check))).toEqual({
      ok: false,
      blocked: "hand-made",
      handMade: ["/repo/.agents/skills/tdd", "/repo/.claude/skills/grill"],
      check,
      receipt: null,
    });
  });

  it("takes a folder Maestro set aside on consent, and still refuses a hand-made one", async () => {
    const copies = deployedCopies([
      {
        target: repo,
        name: "tdd",
        state: { claude: "clean", codex: "not-deployed" },
      },
      { target: repo, name: "grill", state: "not-deployed" },
    ]);
    copies.tree.write("/repo/.agents/skills/tdd/SKILL.md", "put back\n");
    copies.tree.write("/repo/.claude/skills/grill/SKILL.md", "local\n");
    const guard = new LocalCopyGuard({ content: copies.content });
    const scope = { write: "deploy", target: repo } as const;
    const setAsideFolders = ["/repo/.agents/skills/tdd"];
    const tools = ["claude", "codex"] as const;

    const both = await guard.check({
      ...scope,
      names: ["tdd", "grill"],
      tools,
      setAsideFolders,
    });
    expect(guard.admits(scope, both)).toMatchObject({
      blocked: "hand-made",
      handMade: ["/repo/.claude/skills/grill"],
    });

    const own = await guard.check({
      ...scope,
      names: ["tdd"],
      tools,
      setAsideFolders,
    });
    expect(guard.admits(scope, own)).toMatchObject({ blocked: "unverified" });
    expect(guard.admits(scope, own, guard.receipt(scope, own))).toEqual({
      ok: true,
    });
  });

  it("keeps a recorded copy with no hashes on consent, never as hand-made", async () => {
    const copies = deployedCopies([
      { target: repo, name: "tdd", state: "unverifiable" },
    ]);
    const guard = new LocalCopyGuard({ content: copies.content });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    const decision = guard.admits(scope, check);
    expect(decision).toMatchObject({ ok: false, blocked: "unverified" });
    expect(guard.admits(scope, check, guard.receipt(scope, check))).toEqual({
      ok: true,
    });
  });

  it("still blocks an edited copy whose bytes could not be read for consent", async () => {
    const fake = inMemoryDeployedContent();
    fake.setCopy(repo, "tdd", "diverged");
    const guard = new LocalCopyGuard({
      content: {
        readLockfile: (target) => fake.content.readLockfile(target),
        classify: (input) => fake.content.classify(input),
        linkedDestination: (input) => fake.content.linkedDestination(input),
        handMadeFolders: (input) => fake.content.handMadeFolders(input),
        contentDigest: async () => {
          throw new Error("unreadable bytes");
        },
      },
    });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    expect(guard.admits(scope, check)).toMatchObject({
      ok: false,
      blocked: "local-edits",
    });
  });

  it("takes a malformed receipt as no consent at all", async () => {
    const { guard } = guardOver({ "tdd:": "diverged" });
    const scope = { write: "deploy", target: repo } as const;
    const check = await guard.check({ ...scope, names: ["tdd"] });

    expect(guard.admits(scope, check, "not-a-token").ok).toBe(false);
  });
});
