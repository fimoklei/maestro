import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { indexOptions } from "../git/non-interactive";
import { runGitProcess, runGitText } from "../git/run-git-text";
import { MAESTRO_TAGS } from "../harness/harness-git";
import { isOwnChange } from "../harness/own-change";
import type { ReleasedContentReader } from "../harness/released-content";
import { harnessSkillSubpath } from "../inventory/harness-layout";
import { ProcessFailedError, stdoutOf } from "../process/run-process";
import {
  fileCount,
  type SkillTree,
  skillTree,
} from "../skill-content/skill-content";
import type { InventoryGitPort } from "./deploy-skill";

export class InventoryGitAdapter implements InventoryGitPort {
  private readonly deps: {
    resolveRoot: () => Promise<string | undefined>;
    released: ReleasedContentReader;
  };

  constructor(deps: InventoryGitAdapter["deps"]) {
    this.deps = deps;
  }

  async skillExistsAtTag(tag: string, name: string): Promise<boolean> {
    const root = await this.root();
    const listing = stdoutOf(
      await runGitProcess(root, [
        "ls-tree",
        "--name-only",
        await tagRef(root, tag),
        "--",
        harnessSkillSubpath(name),
      ]),
    );
    return listing.trim().length > 0;
  }

  async skillDivergesFromTag(tag: string, name: string): Promise<boolean> {
    const root = await this.root();
    const tagged = await tagRef(root, tag);
    await requireTagCommit(root, tagged);
    const subtree = harnessSkillSubpath(name);
    const mergeBase = await runGitText(root, ["merge-base", "HEAD", tagged]);
    const [working, shared, base] = await Promise.all([
      workingTree(root),
      subtreeAt(root, tagged, subtree),
      subtreeAt(root, mergeBase ?? "HEAD", subtree),
    ]);
    return isOwnChange({
      base,
      shared,
      working: await subtreeAt(root, working, subtree),
    });
  }

  async readSkillFilesAtTag(
    tag: string,
    name: string,
  ): Promise<SkillTree | null> {
    const root = await this.deps.resolveRoot().catch(() => undefined);
    if (root === undefined) {
      return null;
    }
    const files = await this.deps.released
      .skillFiles(root, await tagRef(root, tag), name)
      .catch(() => null);
    if (files === null) return null;
    const tree = skillTree(Object.entries(files));
    return fileCount(tree) === 0 ? null : tree;
  }

  private async root(): Promise<string> {
    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      throw new Error("inventory root is not configured");
    }
    return root;
  }
}

async function requireTagCommit(root: string, tagged: string): Promise<void> {
  stdoutOf(
    await runGitProcess(root, ["rev-parse", "--verify", `${tagged}^{commit}`]),
  );
}

async function workingTree(root: string): Promise<string> {
  const indexDir = await mkdtemp(join(tmpdir(), "maestro-inventory-index-"));
  const options = indexOptions(join(indexDir, "index"));
  try {
    stdoutOf(await runGitProcess(root, ["read-tree", "HEAD"], options));
    stdoutOf(await runGitProcess(root, ["add", "-A"], options));
    return stdoutOf(await runGitProcess(root, ["write-tree"], options)).trim();
  } finally {
    await rm(indexDir, { recursive: true, force: true });
  }
}

async function subtreeAt(
  root: string,
  ref: string,
  subtree: string,
): Promise<string | null> {
  const resolved = await runGitProcess(root, [
    "rev-parse",
    "--verify",
    "--quiet",
    `${ref}:${subtree}`,
  ]);
  if (resolved.ok) {
    return resolved.stdout.trim();
  }
  if (resolved.failure === "failed" && resolved.exitCode === 1) {
    return null;
  }
  throw new ProcessFailedError(resolved);
}

async function tagRef(root: string, tag: string): Promise<string> {
  const fetched = `${MAESTRO_TAGS}/${tag}`;
  const resolved = await runGitProcess(root, [
    "rev-parse",
    "--verify",
    "--quiet",
    `${fetched}^{commit}`,
  ]);
  return resolved.ok ? fetched : `refs/tags/${tag}`;
}
