import { createHash } from "node:crypto";
import { isRootPackage } from "../deploy-state/root-package-skills";
import type { CopyTreeFsPort } from "../filesystem/copy-tree-fs";
import { bytesToLf, textToLf } from "../filesystem/line-endings";
import {
  nameOf,
  relativeBelow,
  relativeInside,
  resolveIn,
} from "../filesystem/path-form";
import type { HarnessGitPort } from "../harness/read-harness-state";
import { harnessSkillSubpath } from "../inventory/harness-layout";
import {
  type LockfileEntry,
  type LockfileReading,
  parseLockfile,
  unreadableCovers,
} from "../lockfile/lockfile";
import {
  compareSkillTrees,
  containsFiles,
  fileCount,
  filesEqualOnlyInLf,
  isSkillContent,
  type SkillTree,
  sameApartFromCrlf,
  skillTree,
} from "../skill-content/skill-content";
import {
  type CopyReading,
  type CopyReadingPort,
  releasesAround,
  type WrittenReading,
} from "./copy-reading";
import type { CrlfCopiesPort, ToolCopy } from "./copy-set-aside";
import type { LinkedDestination } from "./deploy-ports";
import type {
  DeployedContentPort,
  DeployedContentState,
  DeployTarget,
  InventoryGitPort,
} from "./deploy-skill";
import {
  deployTargetSubtrees,
  deployToolFolders,
  SUPPORTED_TOOLS,
  type SupportedTool,
} from "./deploy-tools";
import type { DeployedLocation } from "./deployed-location";

class DeployedSubtreeUnreadableError extends Error {}

type DeployedFileHashes = Record<string, string>;

type HarnessHolds = (name: string, copy: SkillTree) => Promise<boolean>;

type WorkingHarness = {
  resolveRoot: () => Promise<string | undefined>;
  git: Pick<HarnessGitPort, "readWorkingSkillTrees" | "readSkillTreeFiles">;
};

type SubtreeScan = {
  hashes: DeployedFileHashes;
  hashesInLf: DeployedFileHashes;
  fileCount: number;
};

type DeployedCopy = { files: SkillTree; inLf: SkillTree };

export class DeployedContentAdapter
  implements DeployedContentPort, CopyReadingPort, CrlfCopiesPort
{
  private readonly deps: {
    location: Pick<
      DeployedLocation,
      "treeRoot" | "lockfilePath" | "toolRoots" | "platform"
    >;
    inventoryGit?: Pick<InventoryGitPort, "readSkillFilesAtTag">;
    workingHarness?: WorkingHarness;
    fs: CopyTreeFsPort;
  };

  constructor(deps: DeployedContentAdapter["deps"]) {
    this.deps = deps;
  }

  async classify(input: {
    target: DeployTarget;
    name: string;
    tools?: readonly SupportedTool[];
    deployRoot?: string;
    release?: string;
    lockfile: LockfileReading;
  }): Promise<DeployedContentState> {
    const subtrees = this.subtrees(input);
    const baseline = this.baseline(input.lockfile, input.name, subtrees);
    const root = this.deps.location.treeRoot(input.target);
    let scan: SubtreeScan;
    try {
      scan = await this.scanSubtrees(root, subtrees, {
        hash: baseline.kind === "hashes",
      });
    } catch (error) {
      if (error instanceof DeployedSubtreeUnreadableError) {
        return "unreadable";
      }
      throw error;
    }

    if (baseline.kind === "malformed") {
      return "lockfile-malformed";
    }
    if (scan.fileCount === 0) {
      return "not-deployed";
    }
    if (
      (await this.unrecordedFolders(root, input.lockfile, input.name, subtrees))
        .length > 0
    ) {
      return "hand-made";
    }
    if (baseline.kind !== "hashes") {
      return "unverifiable";
    }
    if (
      subtrees.every((subtree) =>
        holdsCopy(
          subtreeTree(baseline.hashes, subtree),
          deployedCopy(scan, subtree),
        ),
      )
    ) {
      return "clean";
    }
    return (await this.equalsRelease(
      input.release,
      input.name,
      subtrees,
      scan,
      baseline.hashes,
    ))
      ? "clean"
      : "diverged";
  }

  openReading(input: Parameters<CopyReadingPort["openReading"]>[0]) {
    const trees = new Map<string, Promise<SkillTree | null>>();
    const releasedTree = (tag: string, name: string) => {
      const key = `${tag}\0${name}`;
      let tree = trees.get(key);
      if (tree === undefined) {
        tree =
          this.deps.inventoryGit
            ?.readSkillFilesAtTag(tag, name)
            .catch(() => null) ?? Promise.resolve(null);
        trees.set(key, tree);
      }
      return tree;
    };
    const holds = async (
      tag: string | undefined,
      name: string,
      copy: DeployedCopy,
    ) => {
      if (tag === undefined) return false;
      const tree = await releasedTree(tag, name);
      return tree !== null && holdsCopy(tree, copy);
    };
    const inHarness = this.openWorkingHarness();
    const { older, latest } = releasesAround(input.release, input.tags);
    const root = this.deps.location.treeRoot(input.target);
    const scanCopy = async (name: string, tool: SupportedTool) => {
      const subtree =
        this.subtrees({ target: input.target, name, tools: [tool] })[0] ?? "";
      try {
        const scan = await this.scanSubtrees(root, [subtree], { hash: true });
        return { subtree, copy: deployedCopy(scan, subtree) };
      } catch (error) {
        if (error instanceof DeployedSubtreeUnreadableError) return null;
        throw error;
      }
    };
    const olderReleaseHolding = async (name: string, copy: DeployedCopy) => {
      for (const tag of older) {
        if (await holds(tag, name, copy)) return tag;
      }
      return null;
    };
    return {
      readWritten: async (
        name: string,
        tool: SupportedTool,
      ): Promise<WrittenReading> => {
        const scanned = await scanCopy(name, tool);
        if (scanned === null) return { kind: "unreadable" };
        if (fileCount(scanned.copy.files) === 0) return { kind: "missing" };
        if (
          input.release === undefined ||
          (await releasedTree(input.release, name)) === null
        ) {
          return { kind: "unreadable" };
        }
        if (await holds(input.release, name, scanned.copy)) {
          return { kind: "at-release" };
        }
        return {
          kind: "not-updated",
          stillAt: await olderReleaseHolding(name, scanned.copy),
          targetRelease: input.release,
        };
      },
      read: async (name: string, tool: SupportedTool): Promise<CopyReading> => {
        const scanned = await scanCopy(name, tool);
        if (scanned === null) return { kind: "unreadable" };
        const { subtree, copy } = scanned;
        const baseline = this.baseline(input.lockfile, name, [subtree]);
        if (baseline.kind === "malformed") return { kind: "unreadable" };
        if (fileCount(copy.files) === 0) return { kind: "missing" };
        if (await holds(input.release, name, copy)) {
          return { kind: "at-release" };
        }
        if (baseline.kind !== "hashes") return { kind: "unverified" };
        const recorded = subtreeTree(baseline.hashes, subtree);
        if (!holdsCopy(recorded, copy)) {
          if (await holds(latest, name, copy)) return { kind: "at-release" };
          return (await inHarness(name, copy.files))
            ? { kind: "edits-in-harness" }
            : { kind: "local-edits" };
        }
        if (
          input.release === undefined ||
          (await releasedTree(input.release, name)) === null
        ) {
          return { kind: "at-release" };
        }
        return {
          kind: "not-updated",
          stillAt: await olderReleaseHolding(name, copy),
          targetRelease: input.release,
        };
      },
    };
  }

  async heldInHarness({
    target,
    names,
    lockfile,
  }: Parameters<CopyReadingPort["heldInHarness"]>[0]): Promise<
    ReadonlySet<string>
  > {
    const inHarness = this.openWorkingHarness();
    const held = await Promise.all(
      names.map(async (name) =>
        (await this.harnessHolds({ target, name, lockfile }, inHarness).catch(
          () => false,
        ))
          ? [name]
          : [],
      ),
    );
    return new Set(held.flat());
  }

  private async harnessHolds(
    input: { target: DeployTarget; name: string; lockfile: LockfileReading },
    inHarness: HarnessHolds,
  ): Promise<boolean> {
    const subtrees = this.subtrees({ target: input.target, name: input.name });
    const baseline = this.baseline(input.lockfile, input.name, subtrees);
    if (baseline.kind !== "hashes") return false;
    const root = this.deps.location.treeRoot(input.target);
    const scan = await this.scanSubtrees(root, subtrees, { hash: true }).catch(
      () => null,
    );
    if (scan === null) return false;
    let held = false;
    for (const subtree of subtrees) {
      const deployed = deployedCopy(scan, subtree);
      if (
        fileCount(deployed.files) === 0 ||
        holdsCopy(subtreeTree(baseline.hashes, subtree), deployed)
      ) {
        continue;
      }
      if (!(await inHarness(input.name, deployed.files))) return false;
      held = true;
    }
    return held;
  }

  private openWorkingHarness(): HarnessHolds {
    const { workingHarness } = this.deps;
    if (workingHarness === undefined) return async () => false;
    const { git } = workingHarness;
    let resolved: Promise<string | undefined> | undefined;
    let storedTrees: ReturnType<typeof git.readWorkingSkillTrees> | undefined;
    const skills = new Map<string, Promise<SkillTree | null>>();
    return async (name, copy) => {
      resolved ??= workingHarness.resolveRoot().catch(() => undefined);
      const root = await resolved;
      if (root === undefined) return false;
      const skill = skills.get(name) ?? this.readWorkingSkill(root, name, asIs);
      skills.set(name, skill);
      const working = await skill;
      if (working === null) return false;
      if (compareSkillTrees(working, copy) === "same") return true;
      const inLf = await this.readWorkingSkill(root, name, bytesToLf);
      const onlyInLf =
        inLf === null ? null : filesEqualOnlyInLf(copy, working, inLf);
      if (onlyInLf === null) return false;
      storedTrees ??= git.readWorkingSkillTrees(root).catch(() => null);
      const tree = (await storedTrees)?.find((stored) => stored.name === name);
      if (tree === undefined) return false;
      const stored = await git
        .readSkillTreeFiles(root, tree.treeHash)
        .catch(() => null);
      return stored !== null && containsFiles(stored, onlyInLf);
    };
  }

  private async readWorkingSkill(
    root: string,
    name: string,
    form: (bytes: Buffer) => Buffer,
  ): Promise<SkillTree | null> {
    const subtree = harnessSkillSubpath(name);
    const scan = await this.scanSubtrees(root, [subtree], {
      hash: true,
      form,
    }).catch(() => null);
    if (scan === null) return null;
    const tree = subtreeTree(scan.hashes, subtree);
    return fileCount(tree) === 0 ? null : tree;
  }

  async copiesOnlyInCrlf(
    input: Parameters<CrlfCopiesPort["copiesOnlyInCrlf"]>[0],
  ): Promise<ToolCopy[]> {
    const { target, names, release } = input;
    const lockfile = await this.readLockfile(target);
    const root = this.deps.location.treeRoot(target);
    const found: ToolCopy[] = [];
    for (const name of names) {
      let released: Promise<SkillTree | null> | undefined;
      for (const tool of input.tools ?? SUPPORTED_TOOLS) {
        const subtrees = this.subtrees({ target, name, tools: [tool] });
        const baseline = this.baseline(lockfile, name, subtrees);
        if (baseline.kind !== "hashes") continue;
        const scan = await this.scanSubtrees(root, subtrees, {
          hash: true,
        }).catch(() => null);
        if (scan === null) continue;
        const copy = deployedCopy(scan, subtrees[0] ?? "");
        if (compareSkillTrees(copy.files, copy.inLf) === "same") continue;
        const recorded = subtreeTree(baseline.hashes, subtrees[0] ?? "");
        if (compareSkillTrees(recorded, copy.files) === "same") continue;
        if (!holdsCopy(recorded, copy)) {
          released ??=
            this.deps.inventoryGit
              ?.readSkillFilesAtTag(release, name)
              .catch(() => null) ?? Promise.resolve(null);
          const tree = await released;
          if (tree === null || !holdsCopy(tree, copy)) continue;
        }
        found.push({ name, tool });
      }
    }
    return found;
  }

  async contentDigest(input: {
    target: DeployTarget;
    name: string;
    tools?: readonly SupportedTool[];
    deployRoot?: string;
  }): Promise<string | null> {
    const root = this.deps.location.treeRoot(input.target);
    const subtrees = this.subtrees(input);
    const scan = await this.scanSubtrees(root, subtrees, { hash: true }).catch(
      () => null,
    );
    return scan === null
      ? null
      : Object.entries(scan.hashes)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([path, hash]) => `${path}=${hash}`)
          .join("\n");
  }

  private async equalsRelease(
    release: string | undefined,
    name: string,
    subtrees: string[],
    scan: SubtreeScan,
    recorded: DeployedFileHashes,
  ): Promise<boolean> {
    if (release === undefined || this.deps.inventoryGit === undefined) {
      return false;
    }
    const released = await this.deps.inventoryGit
      .readSkillFilesAtTag(release, name)
      .catch(() => null);
    if (released === null) {
      return false;
    }
    for (const subtree of subtrees) {
      const deployed = deployedCopy(scan, subtree);
      if (fileCount(deployed.files) === 0) {
        continue;
      }
      if (holdsCopy(subtreeTree(recorded, subtree), deployed)) {
        continue;
      }
      if (!holdsCopy(released, deployed)) {
        return false;
      }
    }
    return true;
  }

  async linkedDestination(input: {
    target: DeployTarget;
    name: string;
    tools?: readonly SupportedTool[];
    deployRoot?: string;
  }): Promise<LinkedDestination | null> {
    const root = this.deps.location.treeRoot(input.target);
    const roots = this.deps.location.toolRoots(input.target);
    const candidates = [
      ...(input.deployRoot === undefined
        ? deployToolFolders(roots, input.tools).map((folder) => ({
            kind: "tool-folder" as const,
            path: resolveIn(root, folder),
          }))
        : []),
      ...this.subtrees(input).map((subtree) => ({
        kind: "skill-folder" as const,
        path: resolveIn(root, subtree),
      })),
    ];
    for (const candidate of candidates) {
      if ((await this.deps.fs.describe(candidate.path))?.kind === "symlink") {
        return candidate;
      }
    }
    return null;
  }

  async handMadeFolders(input: {
    target: DeployTarget;
    name: string;
    tools?: readonly SupportedTool[];
    deployRoot?: string;
    lockfile: LockfileReading;
  }): Promise<string[]> {
    return this.unrecordedFolders(
      this.deps.location.treeRoot(input.target),
      input.lockfile,
      input.name,
      this.subtrees(input),
    );
  }

  private async unrecordedFolders(
    root: string,
    lockfile: LockfileReading,
    name: string,
    subtrees: string[],
  ): Promise<string[]> {
    if (lockfile !== "missing" && !lockfile.ok) {
      return [];
    }
    const entries = lockfile === "missing" ? [] : lockfile.entries;
    const handMade: string[] = [];
    for (const subtree of subtrees) {
      if (entries.some((entry) => recordsFolder(entry, name, subtree))) {
        continue;
      }
      const scan = await this.scanSubtrees(root, [subtree], {
        hash: false,
      }).catch(() => null);
      if (scan !== null && scan.fileCount > 0) {
        handMade.push(resolveIn(root, subtree));
      }
    }
    return handMade;
  }

  private subtrees(input: {
    target: DeployTarget;
    name: string;
    tools?: readonly SupportedTool[];
    deployRoot?: string;
  }): string[] {
    return input.deployRoot === undefined
      ? deployTargetSubtrees(
          input.name,
          this.deps.location.toolRoots(input.target),
          input.tools,
        )
      : [`${input.deployRoot}/skills/${input.name}`];
  }

  async readLockfile(target: DeployTarget): Promise<LockfileReading> {
    const lockfilePath = this.deps.location.lockfilePath(target);
    const file = await this.deps.fs.openFollowingLinks(lockfilePath);
    if (file === "missing") {
      return "missing";
    }
    if (file === null) {
      return { ok: false };
    }
    try {
      return parseLockfile(
        (await file.read()).toString("utf8"),
        this.deps.location.platform,
      );
    } catch {
      return { ok: false };
    } finally {
      await file.close().catch(() => undefined);
    }
  }

  private baseline(
    parsed: LockfileReading,
    name: string,
    subtrees: string[],
  ):
    | { kind: "none" }
    | { kind: "malformed" }
    | { kind: "hashes"; hashes: DeployedFileHashes } {
    if (parsed === "missing") {
      return { kind: "none" };
    }
    if (!parsed.ok) {
      return { kind: "malformed" };
    }

    if (unreadableCovers(parsed.unreadable, name)) {
      return { kind: "malformed" };
    }

    const entry =
      parsed.entries.find(
        (e) => e.virtual_path !== undefined && nameOf(e.virtual_path) === name,
      ) ?? parsed.entries.find(isRootPackage);
    if (entry === undefined) {
      return { kind: "none" };
    }
    const recorded = entry.deployed_file_hashes;
    if (recorded === undefined || Object.keys(recorded).length === 0) {
      return { kind: "none" };
    }
    const hashes = scopeHashesToSubtrees(recorded, subtrees);
    if (Object.keys(hashes).length === 0) {
      return { kind: "none" };
    }
    return { kind: "hashes", hashes };
  }

  private async scanSubtrees(
    root: string,
    subtrees: string[],
    opts: { hash: boolean; form?: (bytes: Buffer) => Buffer },
  ): Promise<SubtreeScan> {
    const { fs } = this.deps;
    const hashes: DeployedFileHashes = {};
    const hashesInLf: DeployedFileHashes = {};
    let fileCount = 0;
    const walk = async (rel: string): Promise<void> => {
      const abs = resolveIn(root, rel);
      const names = await fs.listNames(abs);
      if (names === null) {
        if ((await fs.describe(abs)) === null) {
          return;
        }
        throw new DeployedSubtreeUnreadableError();
      }
      for (const name of names) {
        if (!isSkillContent(name)) {
          continue;
        }
        const childRel = `${rel}/${name}`;
        const childAbs = resolveIn(root, childRel);
        if ((await fs.describe(childAbs))?.kind === "directory") {
          await walk(childRel);
          continue;
        }
        fileCount++;
        const file = await fs.openFollowingLinks(childAbs);
        if (file === "missing" || file === null) {
          throw new DeployedSubtreeUnreadableError();
        }
        try {
          if (opts.hash) {
            const bytes = (opts.form ?? asIs)(await file.read());
            const inLf = textToLf(bytes);
            const hash = hashOf(bytes);
            hashes[childRel] = hash;
            hashesInLf[childRel] = inLf.equals(bytes) ? hash : hashOf(inLf);
          }
        } catch {
          throw new DeployedSubtreeUnreadableError();
        } finally {
          await file.close();
        }
      }
    };
    for (const subtree of subtrees) {
      await walk(subtree);
    }
    return { hashes, hashesInLf, fileCount };
  }
}

const asIs = (bytes: Buffer): Buffer => bytes;

const hashOf = (bytes: Buffer): string =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

const deployedCopy = (scan: SubtreeScan, subtree: string): DeployedCopy => ({
  files: subtreeTree(scan.hashes, subtree),
  inLf: subtreeTree(scan.hashesInLf, subtree),
});

const holdsCopy = (held: SkillTree, copy: DeployedCopy): boolean =>
  sameApartFromCrlf(held, copy.files, copy.inLf);

function recordsFolder(
  entry: LockfileEntry,
  name: string,
  subtree: string,
): boolean {
  const listed = [
    ...(entry.deployed_files ?? []),
    ...Object.keys(entry.deployed_file_hashes ?? {}),
  ];
  if (listed.length === 0) {
    return (
      entry.virtual_path !== undefined && nameOf(entry.virtual_path) === name
    );
  }
  return listed.some((path) => relativeInside(subtree, path) !== null);
}

function subtreeTree(hashes: DeployedFileHashes, subtree: string): SkillTree {
  return skillTree(
    Object.entries(hashes).flatMap(([path, hash]) => {
      const below = relativeBelow(subtree, path);
      return below === null ? [] : [[below, hash] as const];
    }),
  );
}

function scopeHashesToSubtrees(
  hashes: DeployedFileHashes,
  subtrees: string[],
): DeployedFileHashes {
  const scoped: DeployedFileHashes = {};
  for (const [path, hash] of Object.entries(hashes)) {
    if (subtrees.some((subtree) => relativeBelow(subtree, path) !== null)) {
      scoped[path] = hash;
    }
  }
  return scoped;
}
