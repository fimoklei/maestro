import { rm } from "node:fs/promises";
import { join } from "../filesystem/path-form";
import { makeTempDir } from "../filesystem/temp-dir";
import { indexOptions } from "../git/non-interactive";
import { runGitProcess, runGitText } from "../git/run-git-text";
import { MAESTRO_TAGS } from "../harness/harness-git";
import { isOwnChange } from "../harness/own-change";
import type { ReleasedContentReader } from "../harness/released-content";
import { stdoutOf } from "../process/run-process";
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
    platform: NodeJS.Platform;
  };

  constructor(deps: InventoryGitAdapter["deps"]) {
    this.deps = deps;
  }

  async skillExistsAtTag(tag: string, name: string): Promise<boolean> {
    const root = await this.root();
    const tagged = await tagCommit(root, tag);
    return (await this.skillAt(root, tagged, name)) !== null;
  }

  async skillDivergesFromTag(tag: string, name: string): Promise<boolean> {
    const root = await this.root();
    const tagged = await tagCommit(root, tag);
    const shared = await this.skillAt(root, tagged, name);
    const mergeBase = await runGitText(root, ["merge-base", "HEAD", tagged]);
    const [working, base] = await Promise.all([
      workingTree(root, this.deps.platform),
      this.skillAt(root, mergeBase ?? "HEAD", name),
    ]);
    return isOwnChange({
      base,
      shared,
      working: await this.skillAt(root, working, name),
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
      .skillFiles(root, await tagCommit(root, tag), name)
      .catch(() => null);
    if (files === null) return null;
    const tree = skillTree(Object.entries(files));
    return fileCount(tree) === 0 ? null : tree;
  }

  private async skillAt(
    root: string,
    ref: string,
    name: string,
  ): Promise<string | null> {
    const read = await this.deps.released.object(root, ref, {
      type: "skill",
      name,
    });
    if (read === null) {
      throw new Error(`git could not read the skills at ${ref}`);
    }
    return read.object?.hash ?? null;
  }

  private async root(): Promise<string> {
    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      throw new Error("inventory root is not configured");
    }
    return root;
  }
}

async function workingTree(
  root: string,
  platform: NodeJS.Platform,
): Promise<string> {
  const indexDir = await makeTempDir("maestro-inventory-index-", platform);
  const options = indexOptions(join(indexDir, "index"));
  try {
    stdoutOf(await runGitProcess(root, ["read-tree", "HEAD"], options));
    stdoutOf(await runGitProcess(root, ["add", "-A"], options));
    return stdoutOf(await runGitProcess(root, ["write-tree"], options)).trim();
  } finally {
    await rm(indexDir, { recursive: true, force: true });
  }
}

async function tagCommit(root: string, tag: string): Promise<string> {
  const fetched = `${MAESTRO_TAGS}/${tag}`;
  const resolved = await runGitProcess(root, [
    "rev-parse",
    "--verify",
    "--quiet",
    `${fetched}^{commit}`,
  ]);
  return resolved.ok ? resolved.stdout.trim() : `refs/tags/${tag}`;
}
