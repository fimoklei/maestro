import { createHash } from "node:crypto";
import { readBlobs, readObjectIds } from "../git/cat-file-batch";
import { isObjectId } from "../git/object-id";
import { runGit, runGitProcess, runGitText } from "../git/run-git-text";
import {
  HARNESS_CATEGORIES_FILE,
  HARNESS_PROMPTS_DIR,
  HARNESS_SKILLS_DIR,
  harnessSkillSubpath,
} from "../inventory/harness-layout";
import { ReuseGate } from "../reuse-gate";
import {
  type HarnessObject,
  parseTreeListing,
  primitivePath,
  primitivesIn,
  type TreeEntry,
  type TreeListing,
} from "./harness-primitive";
import { type ProposalSubject, subjectPath } from "./proposal-subject";
import type { FileAtRef } from "./read-harness-state";

export type HarnessSkillTree = { name: string; treeHash: string };

export const skillTreesOf = (
  objects: readonly HarnessObject[],
): HarnessSkillTree[] =>
  objects.flatMap(({ type, name, hash }) =>
    type === "skill" ? [{ name, treeHash: hash }] : [],
  );

export type ObjectRead = { object: TreeEntry | null };

const remembered = <T>() =>
  new ReuseGate<T | null>({
    now: () => new Date(),
    keep: (answer) => answer !== null,
  });

const keyOf = (...parts: string[]): string => parts.join("\0");

export class ReleasedContentReader {
  // Only a full answer is remembered; a failure is asked again next time.
  private readonly listings = remembered<TreeListing>();
  private readonly roots = remembered<string[]>();
  private readonly filesAt = remembered<FileAtRef>();
  private readonly manifests = new Map<string, string | null>();
  private readonly prompts = new Map<string, string | null>();
  private readonly files = new Map<string, Record<string, string>>();
  private readonly objectIds = new Map<string, string | null>();

  async skillTrees(
    root: string,
    ref: string,
  ): Promise<HarnessSkillTree[] | null> {
    const objects = await this.primitives(root, ref);
    return objects === null ? null : skillTreesOf(objects);
  }

  async primitives(root: string, ref: string): Promise<HarnessObject[] | null> {
    const listing = await this.listing(root, await objectId(root, ref));
    return listing === null ? null : primitivesIn(listing);
  }

  async object(
    root: string,
    ref: string,
    subject: ProposalSubject,
  ): Promise<ObjectRead | null> {
    const listing = await this.listing(root, await objectId(root, ref));
    return listing === null
      ? null
      : { object: listing.get(subjectPath(subject)) ?? null };
  }

  async objectIdsAt(
    root: string,
    commits: readonly string[],
    subject: ProposalSubject,
  ): Promise<(string | null)[] | null> {
    const path = subjectPath(subject);
    const key = (commit: string) => keyOf(root, commit, path);
    const unread = commits.filter((commit) => !this.objectIds.has(key(commit)));
    const ids = await readObjectIds(
      root,
      unread.map((commit) => `${commit}:${path}`),
    ).catch(() => null);
    if (ids === null) {
      return null;
    }
    unread.forEach((commit, index) => {
      this.objectIds.set(key(commit), ids[index] ?? null);
    });
    return commits.map((commit) => this.objectIds.get(key(commit)) ?? null);
  }

  async rootFiles(root: string, ref: string): Promise<string[] | null> {
    const id = await objectId(root, ref);
    return id === null
      ? null
      : this.roots.run(keyOf(root, id), Number.POSITIVE_INFINITY, () =>
          readRootFilesAt(root, id),
        );
  }

  async fileAt(
    root: string,
    ref: string,
    path: string,
    maxBytes: number,
  ): Promise<FileAtRef | null> {
    const id = await objectId(root, ref);
    return id === null
      ? null
      : this.filesAt.run(
          keyOf(root, id, path, String(maxBytes)),
          Number.POSITIVE_INFINITY,
          () => readFileAt(root, id, path, maxBytes),
        );
  }

  async skillManifests(
    root: string,
    ref: string,
    names: readonly string[],
  ): Promise<Record<string, string | null>> {
    const texts = await this.texts(
      this.manifests,
      root,
      ref,
      names,
      (name) => `${harnessSkillSubpath(name)}/SKILL.md`,
    );
    return Object.fromEntries(
      names.map((name) => [name, texts?.get(name) ?? null]),
    );
  }

  async promptTexts(
    root: string,
    ref: string,
    names: readonly string[],
  ): Promise<Record<string, string> | null> {
    const texts = await this.texts(this.prompts, root, ref, names, (name) =>
      primitivePath({ type: "prompt", name }),
    );
    if (texts === null) {
      return null;
    }
    const found: Record<string, string> = {};
    for (const [name, text] of texts) {
      if (text !== null) {
        found[name] = text;
      }
    }
    return found;
  }

  async skillFiles(
    root: string,
    ref: string,
    name: string,
  ): Promise<Record<string, string> | null> {
    const id = await objectId(root, ref);
    if (id === null) {
      return null;
    }
    const key = keyOf(root, id, name);
    const known = this.files.get(key);
    if (known !== undefined) {
      return known;
    }
    const files = await readFilesAt(root, id, harnessSkillSubpath(name)).catch(
      () => null,
    );
    if (files !== null) {
      this.files.set(key, files);
    }
    return files;
  }

  async treeFiles(
    root: string,
    tree: string,
  ): Promise<Record<string, string> | null> {
    const key = keyOf(root, tree);
    const known = this.files.get(key);
    if (known !== undefined) {
      return known;
    }
    const files = await readFilesAt(root, tree, null).catch(() => null);
    if (files !== null) {
      this.files.set(key, files);
    }
    return files;
  }

  private async listing(
    root: string,
    id: string | null,
  ): Promise<TreeListing | null> {
    return id === null
      ? null
      : this.listings.run(keyOf(root, id), Number.POSITIVE_INFINITY, () =>
          readListingAt(root, id),
        );
  }

  private async texts(
    known: Map<string, string | null>,
    root: string,
    ref: string,
    names: readonly string[],
    pathOf: (name: string) => string,
  ): Promise<Map<string, string | null> | null> {
    const id = await objectId(root, ref);
    const readable = (await this.listing(root, id)) !== null;
    if (id === null || !readable) {
      return null;
    }
    const key = (name: string) => keyOf(root, id, name);
    const unread = [...new Set(names)].filter((name) => !known.has(key(name)));
    const blobs = await readBlobs(
      root,
      unread.map((name) => `${id}:${pathOf(name)}`),
    ).catch(() => null);
    if (blobs === null) {
      return null;
    }
    unread.forEach((name, index) => {
      known.set(key(name), blobs[index]?.toString("utf8") ?? null);
    });
    return new Map(names.map((name) => [name, known.get(key(name)) ?? null]));
  }
}

const objectId = async (root: string, ref: string): Promise<string | null> =>
  isObjectId(ref)
    ? ref
    : runGitText(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);

const readListingAt = async (
  root: string,
  id: string,
): Promise<TreeListing | null> => {
  const listed = await runGitProcess(root, [
    "ls-tree",
    "-z",
    "--full-tree",
    id,
    "--",
    `${HARNESS_SKILLS_DIR}/`,
    `${HARNESS_PROMPTS_DIR}/`,
    HARNESS_CATEGORIES_FILE,
  ]);
  return listed.ok ? parseTreeListing(listed.stdout) : null;
};

const readRootFilesAt = async (
  root: string,
  id: string,
): Promise<string[] | null> => {
  const listed = await runGitProcess(root, ["ls-tree", "-z", id]);
  const entries = listed.ok ? parseTreeListing(listed.stdout) : null;
  return entries === null
    ? null
    : [...entries].flatMap(([name, { type }]) =>
        type === "blob" ? [name] : [],
      );
};

const readFileAt = async (
  root: string,
  id: string,
  path: string,
  maxBytes: number,
): Promise<FileAtRef | null> => {
  const listed = await runGitProcess(root, [
    "ls-tree",
    "-z",
    "-l",
    id,
    "--",
    path,
  ]);
  if (!listed.ok) return null;
  const [meta = "", name] = listed.stdout.split("\0")[0]?.split("\t") ?? [];
  const [, type, hash, size] = meta.split(/\s+/);
  if (name !== path || type !== "blob" || hash === undefined) {
    return { kind: "absent" };
  }
  if (Number(size) > maxBytes) return { kind: "too-large" };
  const read = await runGitProcess(root, ["cat-file", "blob", hash]);
  return read.ok ? { kind: "text", text: read.stdout } : null;
};

const readFilesAt = async (
  root: string,
  id: string,
  subtree: string | null,
): Promise<Record<string, string> | null> => {
  const listing = await runGit(root, [
    "ls-tree",
    "-r",
    "-z",
    "--name-only",
    id,
    ...(subtree === null ? [] : ["--", subtree]),
  ]);
  if (!listing.ok) {
    return null;
  }
  const paths = listing.stdout.split("\0").filter((path) => path !== "");
  const blobs = await readBlobs(
    root,
    paths.map((path) => `${id}:${path}`),
  );
  const files: Record<string, string> = {};
  for (const [index, path] of paths.entries()) {
    const bytes = blobs[index];
    // A file the batch cannot answer leaves no proof of the release's content.
    if (bytes === null || bytes === undefined) {
      return null;
    }
    files[subtree === null ? path : path.slice(subtree.length + 1)] =
      `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
  }
  return files;
};
