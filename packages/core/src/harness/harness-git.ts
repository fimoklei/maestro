import { access, rm } from "node:fs/promises";
import { type GitOrigin, parseGitOrigin } from "../deploy/git-origin";
import { fromSystem, resolveIn } from "../filesystem/path-form";
import { makeTempDir } from "../filesystem/temp-dir";
import { readCommitIdentity } from "../git/commit-identity";
import { readConfiguredGitOriginUrl } from "../git/configured-origin";
import { NO_HOOKS } from "../git/non-interactive";
import { runGitProcess, runGitText } from "../git/run-git-text";
import { readRemoteDefaultBranch } from "../inventory/default-branch";
import { type SkillTree, skillTree } from "../skill-content/skill-content";
import { classifyFetchFailure } from "./classify-fetch-failure";
import { classifyGitError } from "./classify-git-error";
import { classifyPushFailure } from "./classify-push-failure";
import { withdrawOnDefaultBranch } from "./default-branch-withdrawal-git";
import {
  type HarnessObject,
  type HarnessPrimitiveType,
  PROPOSAL_REFS,
  type PrimitiveRef,
  proposalBranch,
  proposalBranchLeaf,
} from "./harness-primitive";
import {
  commitSubjectsOnto,
  hashWorkingPrimitive,
  listWorkingPrimitives,
  primitiveOnDisk,
  readAuthors,
  readListProposal,
  readProposalRefs,
  readStagedDifference,
  readWorkingDifferences,
  writePrimitiveInto,
} from "./harness-primitive-git";
import { pushListFile } from "./list-file-git";
import {
  deleteProposalBranch,
  readBranchAuthorship,
  readCommitEmail,
  readOwnSharedChanges,
  readUnproposedFiles,
} from "./proposal-branch-git";
import { type ProposalKind, proposalTitle } from "./proposal-request";
import type { ListSubject, ProposalSubject } from "./proposal-subject";
import { pushesWhereItFetched } from "./push-destination";
import type {
  BranchAuthorship,
  CloneSync,
  DefaultBranchWithdrawal,
  FileAtRef,
  HarnessFacts,
  HarnessFetchOutcome,
  HarnessGitPort,
  HarnessMovementTrees,
  HarnessTag,
  ListFilePush,
  ListProposalRefs,
  ListPushOutcome,
  PromoteSkillOutcome,
  PublishTagOutcome,
  SkillPushOutcome,
  WithdrawalPushOutcome,
  WorktreeAmbiguity,
} from "./read-harness-state";
import {
  type HarnessSkillTree,
  type ReleasedContentReader,
  skillTreesOf,
} from "./released-content";
import { remoteBranchHolds } from "./remote-branch-holds";

const REMOTE_HEAD = "refs/remotes/origin/HEAD";

export const MAESTRO_TAGS = "refs/maestro/tags";
const TAG_REFSPEC = `+refs/tags/*:${MAESTRO_TAGS}/*`;
const FETCHED_KEY = "maestro.harnessFetched";
const BRANCH_REFSPEC = "+refs/heads/*:refs/remotes/origin/*";

const TAG_FORMAT = `%(refname:lstrip=${MAESTRO_TAGS.split("/").length})\t%(objectname)\t%(*objectname)`;

export class HarnessGitAdapter implements HarnessGitPort {
  private readonly released: ReleasedContentReader;
  private readonly platform: NodeJS.Platform;

  // One reader per server, shared with the inventory adapter, so released
  // content read once is remembered across requests.
  constructor(deps: {
    released: ReleasedContentReader;
    platform: NodeJS.Platform;
  }) {
    this.released = deps.released;
    this.platform = deps.platform;
  }

  async fetch(root: string): Promise<HarnessFetchOutcome> {
    const fetched = await runGitProcess(root, [
      "fetch",
      "--prune",
      "origin",
      BRANCH_REFSPEC,
      TAG_REFSPEC,
    ]);
    if (!fetched.ok) {
      return classifyGitError(fetched, classifyFetchFailure);
    }
    if (!(await this.wasFetched(root))) {
      await runGitProcess(root, ["config", "--local", FETCHED_KEY, "true"]);
    }
    const headSet = await runGitProcess(root, [
      "remote",
      "set-head",
      "origin",
      "--auto",
    ]);
    return headSet.ok
      ? "fetched"
      : classifyGitError(headSet, classifyFetchFailure);
  }

  async wasFetched(root: string): Promise<boolean> {
    const value = await runGitText(root, [
      "config",
      "--local",
      "--get",
      FETCHED_KEY,
    ]);
    return value === "true";
  }

  async publishTag(
    root: string,
    name: string,
    commit: string,
    defaultBranch: string,
  ): Promise<PublishTagOutcome> {
    const branchRef = `refs/heads/${defaultBranch}`;
    const pushed = await runGitProcess(root, [
      ...NO_HOOKS,
      "push",
      "--atomic",
      `--force-with-lease=${branchRef}:${commit}`,
      "origin",
      `${commit}:refs/tags/${name}`,
      `${commit}:${branchRef}`,
    ]);
    if (!pushed.ok) {
      const failure = classifyGitError(pushed, classifyPushFailure);
      const settled = await this.settlePush(
        root,
        name,
        commit,
        failure === "refused" ? "push-failed" : failure,
      );
      if (settled !== "pushed") {
        return settled;
      }
    }
    await runGitProcess(root, [
      "update-ref",
      `${MAESTRO_TAGS}/${name}`,
      commit,
    ]);
    return "pushed";
  }

  private async settlePush(
    root: string,
    name: string,
    commit: string,
    failure: PublishTagOutcome,
  ): Promise<PublishTagOutcome> {
    if (failure === "already-exists" || failure === "stale-tip") {
      return failure;
    }
    const listing = await runGitText(root, [
      "ls-remote",
      "origin",
      `refs/tags/${name}`,
    ]);
    if (listing === null) {
      return failure;
    }
    const [published] = listing.split("\t");
    // A different object is another author's tag: never force over it.
    return published === commit ? "pushed" : "already-exists";
  }

  // Built in throwaway indexes only: never checks out, stages in the author's
  // index, moves HEAD, or names a local branch (#574, #578).
  async pushPromotion(
    root: string,
    ref: PrimitiveRef,
    base: string,
    kind: Exclude<ProposalKind, "deletion">,
  ): Promise<PromoteSkillOutcome> {
    if (!(await primitiveOnDisk(root, ref))) {
      return "skill-missing";
    }

    if (!(await this.pushLandsWhereItFetched(root))) {
      return "push-elsewhere";
    }

    const indexDir = await makeTempDir(
      "maestro-harness-promote-",
      this.platform,
    );
    let commit: string;
    try {
      const readWorking = () =>
        hashWorkingPrimitive(root, ref, indexDir, this.released);
      const object = await readWorking();

      const branchRef = `${PROPOSAL_REFS}/${proposalBranchLeaf(ref)}`;
      await this.refreshProposalRef(root, ref);
      const existingTip = await runGitText(root, ["rev-parse", branchRef]);
      if (existingTip !== null) {
        const existing = await this.objectHashAt(root, existingTip, ref);
        if (existing === object.hash) {
          if ((await readWorking()).hash !== object.hash) {
            return "source-changed";
          }
          return "pushed";
        }
      }

      commit = await commitSubjectsOnto(root, [{ subject: ref, object }], {
        treeBase: base,
        parents: [existingTip ?? base],
        indexDir,
        message: proposalTitle(ref, kind),
      });
      if ((await readWorking()).hash !== object.hash) {
        return "source-changed";
      }
    } catch {
      return "commit-failed";
    } finally {
      await rm(indexDir, { recursive: true, force: true });
    }
    return await this.pushProposal(root, ref, commit);
  }

  async pushDeletion(
    root: string,
    ref: PrimitiveRef,
    base: string,
  ): Promise<SkillPushOutcome> {
    // Re-read: the author may restore it while confirmation is in flight.
    if (await primitiveOnDisk(root, ref)) {
      return "source-changed";
    }
    if (!(await this.pushLandsWhereItFetched(root))) {
      return "push-elsewhere";
    }

    const indexDir = await makeTempDir(
      "maestro-harness-delete-",
      this.platform,
    );
    let commit: string;
    try {
      const branchRef = `${PROPOSAL_REFS}/${proposalBranchLeaf(ref)}`;
      await this.refreshProposalRef(root, ref);
      const existingTip = await runGitText(root, ["rev-parse", branchRef]);
      if (existingTip !== null) {
        const existing = await this.objectHashAt(root, existingTip, ref);
        if (existing === null) {
          return "pushed";
        }
      }

      commit = await commitSubjectsOnto(
        root,
        [{ subject: ref, object: null }],
        {
          treeBase: base,
          parents: [existingTip ?? base],
          indexDir,
          message: proposalTitle(ref, "deletion"),
        },
      );
      // Reappeared since the guard: refuse, a pushed branch cannot be taken back.
      if (await primitiveOnDisk(root, ref)) {
        return "source-changed";
      }
    } catch {
      return "commit-failed";
    } finally {
      await rm(indexDir, { recursive: true, force: true });
    }
    return await this.pushProposal(root, ref, commit);
  }

  async withdrawOnDefaultBranch(
    root: string,
    withdrawal: DefaultBranchWithdrawal,
  ): Promise<WithdrawalPushOutcome> {
    return await withdrawOnDefaultBranch(root, withdrawal, {
      content: this.released,
      platform: this.platform,
      pushLandsWhereItFetched: () => this.pushLandsWhereItFetched(root),
    });
  }

  async pushListFile(
    root: string,
    push: ListFilePush,
  ): Promise<ListPushOutcome> {
    return await pushListFile(root, push, {
      platform: this.platform,
      pushLandsWhereItFetched: () => this.pushLandsWhereItFetched(root),
    });
  }

  async readUnproposedFiles(
    root: string,
    ref: PrimitiveRef,
  ): Promise<string[] | null> {
    return await readUnproposedFiles(root, ref);
  }

  async readWorkingDifferences(
    root: string,
    refs: readonly PrimitiveRef[],
    commit: string,
  ): Promise<string[] | null> {
    return await readWorkingDifferences(root, refs, commit, this.platform);
  }

  async readAuthoredHere(
    root: string,
    subject: ProposalSubject,
    base: string,
  ): Promise<BranchAuthorship> {
    return await readBranchAuthorship(
      root,
      subject,
      base,
      await readCommitEmail(root),
    );
  }

  async readPushesWhereItFetched(root: string): Promise<boolean> {
    return await this.pushLandsWhereItFetched(root);
  }

  async deleteProposalBranch(
    root: string,
    subject: ProposalSubject,
  ): Promise<"deleted" | "failed"> {
    if (!(await this.pushLandsWhereItFetched(root))) {
      return "failed";
    }
    return await deleteProposalBranch(root, subject);
  }

  async readWorktreeAmbiguity(root: string): Promise<WorktreeAmbiguity | null> {
    const sparse = await runGitText(root, [
      "config",
      "--type=bool",
      "--get",
      "core.sparseCheckout",
    ]);
    if (sparse === "true") {
      return "sparse-checkout";
    }
    if (await this.refExists(root, "MERGE_HEAD")) {
      return "merge-in-progress";
    }
    for (const dir of ["rebase-merge", "rebase-apply"]) {
      const path = await runGitText(root, ["rev-parse", "--git-path", dir]);
      if (
        path !== null &&
        (await pathExists(resolveIn(root, fromSystem(path, this.platform))))
      ) {
        return "rebase-in-progress";
      }
    }
    const unmerged = await this.readRawOutput(root, ["ls-files", "--unmerged"]);
    if (unmerged === null) {
      return "unreadable";
    }
    return unmerged.trim() === "" ? null : "unresolved-conflicts";
  }

  private async refExists(root: string, ref: string): Promise<boolean> {
    return (
      (await runGitText(root, ["rev-parse", "--verify", "--quiet", ref])) !==
      null
    );
  }

  private async pushLandsWhereItFetched(root: string): Promise<boolean> {
    const listed = await runGitText(root, [
      "remote",
      "get-url",
      "--push",
      "--all",
      "origin",
    ]);
    return pushesWhereItFetched(
      await runGitText(root, ["remote", "get-url", "origin"]),
      listed === null ? [] : listed.split("\n").filter((url) => url !== ""),
    );
  }

  private async refreshProposalRef(
    root: string,
    ref: PrimitiveRef,
  ): Promise<void> {
    await runGitProcess(root, [
      "fetch",
      "origin",
      `+refs/heads/${proposalBranch(ref)}:${PROPOSAL_REFS}/${proposalBranchLeaf(ref)}`,
    ]);
  }

  // Never `--force`: a branch this commit does not descend from is a refusal,
  // not a history to overwrite (#578).
  private async pushProposal(
    root: string,
    ref: PrimitiveRef,
    commit: string,
  ): Promise<SkillPushOutcome> {
    const pushed = await runGitProcess(root, [
      ...NO_HOOKS,
      "push",
      "origin",
      `${commit}:refs/heads/${proposalBranch(ref)}`,
    ]);
    if (pushed.ok) {
      return "pushed";
    }
    const failure =
      classifyGitError(pushed, classifyFetchFailure) === "offline"
        ? "offline"
        : "push-failed";
    return await this.settlePromotion(root, ref, commit, failure);
  }

  private async settlePromotion(
    root: string,
    ref: PrimitiveRef,
    commit: string,
    failure: SkillPushOutcome,
  ): Promise<SkillPushOutcome> {
    const branchRef = `refs/heads/${proposalBranch(ref)}`;
    const holds = await remoteBranchHolds(
      root,
      branchRef,
      commit,
      `+${branchRef}:${PROPOSAL_REFS}/${proposalBranchLeaf(ref)}`,
    );
    return holds ? "pushed" : failure;
  }

  async readFacts(root: string): Promise<HarnessFacts> {
    return {
      originUrl: await readConfiguredGitOriginUrl(root),
      defaultBranch: await readRemoteDefaultBranch(root),
      defaultBranchCommit: await runGitText(root, ["rev-parse", REMOTE_HEAD]),
      tags: await this.readTags(root),
    };
  }

  async readMovementTrees(root: string): Promise<HarnessMovementTrees | null> {
    const base = await this.remoteHeadCommit(root);
    const remote =
      base === null ? null : await this.released.primitives(root, base);
    const local = await this.released.primitives(root, "HEAD");
    const working = await listWorkingPrimitives(
      root,
      this.released,
      this.platform,
    );
    if (
      base === null ||
      remote === null ||
      local === null ||
      working === null
    ) {
      return null;
    }
    const promote = await readProposalRefs(root, this.released, base);
    const hashesOf = (objects: HarnessObject[], type: HarnessPrimitiveType) =>
      Object.fromEntries(
        objects
          .filter((object) => object.type === type)
          .map((object) => [object.name, object.hash]),
      );
    const typed = (type: HarnessPrimitiveType) => ({
      remote: hashesOf(remote, type),
      promote: promote[type],
      local: hashesOf(local, type),
      working: hashesOf(working, type),
    });
    return { skill: typed("skill"), prompt: typed("prompt") };
  }

  async readWorkingSkillTrees(
    root: string,
  ): Promise<HarnessSkillTree[] | null> {
    const working = await listWorkingPrimitives(
      root,
      this.released,
      this.platform,
    );
    return working === null ? null : skillTreesOf(working);
  }

  async readSkillTreeFiles(
    root: string,
    treeHash: string,
  ): Promise<SkillTree | null> {
    const files = await this.released.treeFiles(root, treeHash);
    return files === null ? null : skillTree(Object.entries(files));
  }

  async readListProposal(
    root: string,
    subject: ListSubject,
  ): Promise<ListProposalRefs | null> {
    const base = await this.remoteHeadCommit(root);
    return base === null
      ? null
      : readListProposal(root, this.released, subject, base);
  }

  // Takes the exact commit, never `origin/HEAD`: a concurrent fetch can re-point
  // that ref and mix two snapshots of the remote (#579).
  async mergeBaseCommit(
    root: string,
    remoteCommit: string,
  ): Promise<string | null> {
    return runGitText(root, ["merge-base", remoteCommit, "HEAD"]);
  }

  readOwnSharedChanges = readOwnSharedChanges;
  readCommitIdentity = readCommitIdentity;

  async readCloneSync(root: string): Promise<CloneSync> {
    return (await this.refExists(root, "HEAD")) ? "current" : "unreadable";
  }

  readLocalHeadCommit(root: string): Promise<string | null> {
    return runGitText(root, ["rev-parse", "HEAD"]);
  }

  readPrimitives(root: string, ref: string): Promise<HarnessObject[] | null> {
    return this.released.primitives(root, ref);
  }

  readRootFiles(root: string, ref: string): Promise<string[] | null> {
    return this.released.rootFiles(root, ref);
  }

  readFileAt(
    root: string,
    ref: string,
    path: string,
    maxBytes: number,
  ): Promise<FileAtRef | null> {
    return this.released.fileAt(root, ref, path, maxBytes);
  }

  async readListHash(
    root: string,
    ref: string,
    subject: ListSubject,
  ): Promise<{ hash: string | null } | null> {
    const read = await this.released.object(root, ref, subject);
    return read === null ? null : { hash: read.object?.hash ?? null };
  }

  readAuthors = readAuthors;
  readStagedDifference = readStagedDifference;

  writePrimitiveInto(
    root: string,
    ref: PrimitiveRef,
    commit: string,
    into: string,
  ): Promise<"written" | "missing" | "failed"> {
    return writePrimitiveInto(
      root,
      ref,
      commit,
      into,
      this.released,
      this.platform,
    );
  }

  async readOrigin(root: string): Promise<GitOrigin | null> {
    const url = await readConfiguredGitOriginUrl(root);
    return url === null ? null : parseGitOrigin(url);
  }

  async readSkillTreesAtTag(
    root: string,
    tag: string,
  ): Promise<HarnessSkillTree[] | null> {
    return this.released.skillTrees(root, `${MAESTRO_TAGS}/${tag}`);
  }

  async readPrimitivesAtTag(
    root: string,
    tag: string,
  ): Promise<HarnessObject[] | null> {
    return this.released.primitives(root, `${MAESTRO_TAGS}/${tag}`);
  }

  async readSkillManifestsAtTag(
    root: string,
    tag: string,
    names: string[],
  ): Promise<Record<string, string | null>> {
    return this.released.skillManifests(root, `${MAESTRO_TAGS}/${tag}`, names);
  }

  async readPromptTextsAtTag(
    root: string,
    tag: string,
    names: string[],
  ): Promise<Record<string, string> | null> {
    return this.released.promptTexts(root, `${MAESTRO_TAGS}/${tag}`, names);
  }

  readSkillTrees(
    root: string,
    ref: string,
  ): Promise<HarnessSkillTree[] | null> {
    return this.released.skillTrees(root, ref);
  }

  readSkillManifests(
    root: string,
    ref: string,
    names: string[],
  ): Promise<Record<string, string | null>> {
    return this.released.skillManifests(root, ref, names);
  }

  private async objectHashAt(
    root: string,
    commit: string,
    ref: PrimitiveRef,
  ): Promise<string | null> {
    const read = await this.released.object(root, commit, ref);
    return read?.object?.hash ?? null;
  }

  private remoteHeadCommit(root: string): Promise<string | null> {
    return runGitText(root, [
      "rev-parse",
      "--verify",
      "--quiet",
      `${REMOTE_HEAD}^{commit}`,
    ]);
  }

  private async readRawOutput(
    root: string,
    args: string[],
  ): Promise<string | null> {
    const read = await runGitProcess(root, args);
    return read.ok ? read.stdout : null;
  }

  async readTags(root: string): Promise<HarnessTag[] | null> {
    const listing = await this.readRawOutput(root, [
      "for-each-ref",
      `--format=${TAG_FORMAT}`,
      MAESTRO_TAGS,
    ]);
    if (listing === null) {
      return null;
    }

    return listing
      .trim()
      .split("\n")
      .flatMap((line) => {
        const [name, objectName = "", peeled = ""] = line.split("\t");
        const commit = peeled || objectName;
        return name && commit ? [{ name, commit }] : [];
      });
  }
}

const pathExists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );
