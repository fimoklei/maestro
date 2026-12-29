import type { ToolRoots } from "../deploy/deploy-tools";
import { parseGitOrigin } from "../deploy/git-origin";
import { isValidSkillSlug } from "../deploy/package-ref";
import {
  attributeRootPackageFiles,
  isRootPackage,
  skillPrefixes,
} from "../deploy-state/root-package-skills";
import type {
  CopySkillFolderError,
  CopySkillFolderInput,
  CopySkillFolderResult,
} from "../filesystem/copy-skill-folder";
import { type CopyTreeFsPort, readBytes } from "../filesystem/copy-tree-fs";
import {
  isAbsolute,
  join,
  nameOf,
  relativeBelow,
  relativeInside,
  resolveIn,
} from "../filesystem/path-form";
import {
  readSkillFolder,
  type SameTreeFs,
  sameExecutableBits,
} from "../filesystem/same-tree";
import { HARNESS_SKILLS_DIR } from "../inventory/harness-layout";
import {
  claudeSkillName,
  type LockfileEntry,
  parseLockfile,
} from "../lockfile/lockfile";
import type { FileSystemPort } from "../registry/file-system";
import {
  equalsWorkingSkill,
  fileContent,
  type SkillFiles,
  skillFiles,
} from "../skill-content/skill-content";
import { readFrontmatter } from "./frontmatter";
import { ensureHarnessPrimitiveDir } from "./harness-primitive-dir";
import type { ImportMode } from "./import-mode";
import { type OwnChangeGit, readOwnChanges } from "./own-change";
import type { HarnessGitPort } from "./read-harness-state";
import {
  type ManifestAdvisory,
  manifestAdvisories,
  rewriteFrontmatterName,
} from "./skill-manifest";
import { proposeSkillSlug } from "./skill-slug";
import { validateSkillStructure } from "./validate-skill-structure";

export type ImportSourceBlocker =
  | "source-unreadable"
  | "outside-root"
  | "deployed-copy"
  | "origin-unproven"
  | "missing-manifest"
  | "invalid-frontmatter"
  | "empty-description"
  | "nothing-to-carry-back";

export type ImportNameBlocker = "invalid-name" | "name-taken";

export type ImportSkillError =
  | "not-configured"
  | "destination-unsafe"
  | "replaces-own-change"
  | ImportSourceBlocker
  | ImportNameBlocker
  | CopySkillFolderError;

export type ImportCheck = {
  mode: ImportMode;
  // In update mode, the recorded skill's name, never the caller's.
  name: string;
  sourceBlocker: ImportSourceBlocker | null;
  nameBlocker: ImportNameBlocker | null;
  advisories: ManifestAdvisory[];
  category: string | null;
  ownChange: boolean;
};

export type ImportCheckResult =
  { ok: true; check: ImportCheck } | { ok: false; error: "not-configured" };

export type ImportSkillResult =
  | { ok: true; mode: ImportMode; name: string; skipped: number }
  | { ok: false; error: ImportSkillError };

export type ImportSkillInput = { source: string; name?: string };

export type OwnChangeConsent = { replaceOwnChange: boolean };

export type DeployedTarget = {
  treeRoot: string;
  lockfilePath: string;
  roots: ToolRoots;
};

type ImportFs = Pick<
  FileSystemPort,
  | "realpath"
  | "isDirectory"
  | "exists"
  | "readFile"
  | "writeFile"
  | "ensureDir"
  | "listRawEntries"
>;

const MANIFEST_ONLY = new Set(["SKILL.md"]);

const withManifest = (beside: SkillFiles, manifest: Buffer): SkillFiles =>
  skillFiles([...beside.files, ["SKILL.md", fileContent(manifest)]]);

export class ImportSkill {
  private readonly tree: SameTreeFs;
  private readonly deps: {
    resolveRoot: () => Promise<string | undefined>;
    fs: ImportFs;
    facts: Pick<CopyTreeFsPort, "describe" | "openFollowingLinks">;
    homeRoot: () => string;
    platform: NodeJS.Platform;
    copy: { copy(input: CopyRequest): Promise<CopySkillFolderResult> };
    git: OwnChangeGit & Pick<HarnessGitPort, "readSkillTreeFiles">;
    deployedTargets: () => Promise<DeployedTarget[]>;
  };

  constructor(deps: ImportSkill["deps"]) {
    this.deps = deps;
    this.tree = {
      listRawEntries: (path) => deps.fs.listRawEntries(path),
      describe: (path) => deps.facts.describe(path),
      openFollowingLinks: (path) => deps.facts.openFollowingLinks(path),
    };
  }

  async check(input: ImportSkillInput): Promise<ImportCheckResult> {
    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      return { ok: false, error: "not-configured" };
    }
    return { ok: true, check: (await this.inspect(root, input)).check };
  }

  async execute(
    input: ImportSkillInput,
    consent: OwnChangeConsent,
  ): Promise<ImportSkillResult> {
    return await this.land(input, "single", consent);
  }

  async add(input: ImportSkillInput): Promise<ImportSkillResult> {
    return await this.land(input, "add", { replaceOwnChange: false });
  }

  async replace(
    input: ImportSkillInput,
    consent: OwnChangeConsent,
  ): Promise<ImportSkillResult> {
    return await this.land(input, "replace", consent);
  }

  async judgeReplace(input: ImportSkillInput): Promise<
    | {
        ok: true;
        verdict: {
          name: string;
          replaces: boolean;
          refusal: ImportSkillError | null;
          category: string | null;
          ownChange: boolean;
        };
      }
    | { ok: false; error: "not-configured" }
  > {
    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      return { ok: false, error: "not-configured" };
    }
    const inspected = await this.inspect(root, input);
    const { check } = inspected;
    return {
      ok: true,
      verdict: {
        name: check.name,
        replaces: replacesHeld(check),
        refusal: await this.blocker(root, inspected, "replace"),
        category: check.category,
        ownChange: check.ownChange,
      },
    };
  }

  private async land(
    input: ImportSkillInput,
    policy: LandPolicy,
    consent: OwnChangeConsent,
  ): Promise<ImportSkillResult> {
    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      return { ok: false, error: "not-configured" };
    }
    const inspected = await this.inspect(root, input);
    const { check, source } = inspected;
    const blocker = await this.blocker(root, inspected, policy);
    if (blocker !== null) {
      return { ok: false, error: blocker };
    }
    if (check.ownChange && !consent.replaceOwnChange) {
      return { ok: false, error: "replaces-own-change" };
    }
    if (source === null) {
      return { ok: false, error: "source-unreadable" };
    }

    const destinationParent = await this.skillsDir(root);
    if (destinationParent === null) {
      return { ok: false, error: "destination-unsafe" };
    }
    const copied = await this.deps.copy.copy({
      // The checked canonical path, never the browser's: a link may have moved.
      source,
      destinationParent,
      name: check.name,
      // A single import replaces only where provenance proved it is the
      // harness's own skill (#732).
      replaceExisting:
        policy === "replace" ? replacesHeld(check) : check.mode === "update",
      finalize: (payload) => this.stampName(payload, check.name),
    });
    if (!copied.ok) {
      return { ok: false, error: copied.error };
    }

    return {
      ok: true,
      mode: check.mode,
      name: check.name,
      skipped: copied.skipped,
    };
  }

  private async blocker(
    root: string,
    { check, source, workingTree }: Inspected,
    policy: LandPolicy,
  ): Promise<ImportSkillError | null> {
    if (policy === "add") {
      return addBlocker(check);
    }
    if (check.sourceBlocker !== null) {
      return check.sourceBlocker;
    }
    if (policy === "replace" && check.nameBlocker === "name-taken") {
      return source === null
        ? "source-unreadable"
        : await this.judgeUpdate(root, source, check.name, workingTree);
    }
    return check.nameBlocker;
  }

  private async skillsDir(root: string): Promise<string | null> {
    const resolved = await ensureHarnessPrimitiveDir(
      this.deps.fs,
      root,
      "skill",
    );
    return resolved.ok ? resolved.dir : null;
  }

  private async inspect(
    root: string,
    input: ImportSkillInput,
  ): Promise<Inspected> {
    const source = await this.realSource(input.source);
    const raw =
      source === null
        ? null
        : await this.readManifest(join(source, "SKILL.md"));
    const within = source !== null && (await this.withinHome(source));
    const provenance: Provenance =
      source === null || !within
        ? { kind: "none" }
        : await this.readProvenance(root, source);
    const name =
      provenance.kind === "own"
        ? provenance.name
        : (input.name ??
          proposeSkillSlug(source === null ? "" : nameOf(source)));
    const mode = provenance.kind === "own" ? "update" : "add";
    const nameBlocker =
      provenance.kind === "own" ? null : await this.judgeName(root, name);
    const clone = replacesHeld({ mode, nameBlocker })
      ? await readOwnChanges(this.deps.git, root)
      : null;
    const workingTree = clone?.trees?.skill.working[name] ?? null;
    const check: ImportCheck = {
      mode,
      name,
      sourceBlocker: await this.judgeSource(root, {
        source,
        within,
        raw,
        provenance,
        workingTree,
      }),
      nameBlocker,
      advisories: raw === null ? [] : manifestAdvisories(raw),
      category:
        raw === null ? null : (readFrontmatter(raw)?.fields.category ?? null),
      ownChange: clone?.isOwnChange({ type: "skill", name }) ?? false,
    };
    return { check, source, workingTree };
  }

  private async realSource(source: string): Promise<string | null> {
    let real: string;
    try {
      real = await this.deps.fs.realpath(source);
    } catch {
      return null;
    }
    return (await this.deps.fs.isDirectory(real)) ? real : null;
  }

  private async readManifest(path: string): Promise<string | null> {
    try {
      return await this.deps.fs.readFile(path);
    } catch {
      return null;
    }
  }

  private async judgeSource(
    root: string,
    what: {
      source: string | null;
      within: boolean;
      raw: string | null;
      provenance: Provenance;
      workingTree: string | null;
    },
  ): Promise<ImportSourceBlocker | null> {
    const { source, within, raw, provenance, workingTree } = what;
    if (source === null) {
      return "source-unreadable";
    }
    if (!within) {
      return "outside-root";
    }
    // Before the manifest: a foreign or unproven deployed copy is refused whatever it holds.
    if (provenance.kind === "foreign") {
      return "deployed-copy";
    }
    if (provenance.kind === "unproven") {
      return "origin-unproven";
    }
    const structure = validateSkillStructure(raw);
    if (structure !== null) {
      return structure;
    }
    return provenance.kind === "own"
      ? await this.judgeUpdate(root, source, provenance.name, workingTree)
      : null;
  }

  private async judgeUpdate(
    root: string,
    source: string,
    name: string,
    workingTree: string | null,
  ): Promise<ImportSourceBlocker | null> {
    return (await this.carriesNoChange(root, source, name, workingTree))
      ? "nothing-to-carry-back"
      : null;
  }

  // Anything unreadable counts as a difference (#733).
  private async carriesNoChange(
    root: string,
    source: string,
    name: string,
    workingTree: string | null,
  ): Promise<boolean> {
    const held = join(root, HARNESS_SKILLS_DIR, name);
    const [bytes, heldManifest] = await Promise.all([
      readBytes(this.tree, join(source, "SKILL.md")),
      readBytes(this.tree, join(held, "SKILL.md")),
    ]);
    if (bytes === null || heldManifest === null) {
      return false;
    }
    const raw = bytes.toString("utf8");
    const stamped = rewriteFrontmatterName(raw, name);
    if (stamped === null) {
      return false;
    }
    const landed = stamped === raw ? bytes : Buffer.from(stamped);
    const [copy, working] = await Promise.all([
      readSkillFolder(this.tree, source, MANIFEST_ONLY),
      readSkillFolder(this.tree, held, MANIFEST_ONLY),
    ]);
    if (
      copy === null ||
      working === null ||
      !sameExecutableBits(copy, working)
    ) {
      return false;
    }
    return await equalsWorkingSkill(
      withManifest(copy.files, landed),
      withManifest(working.files, heldManifest),
      async () =>
        workingTree === null
          ? null
          : await this.deps.git.readSkillTreeFiles(root, workingTree),
    );
  }

  private async readProvenance(
    root: string,
    source: string,
  ): Promise<Provenance> {
    for (const target of await this.deps.deployedTargets()) {
      for (const entry of await this.readEntries(target.lockfilePath)) {
        for (const file of entry.deployed_files ?? []) {
          if (!withinTarget(file, target.roots)) {
            continue;
          }
          const real = await this.deps.fs
            .realpath(resolveIn(target.treeRoot, file))
            .catch(() => null);
          if (real !== source) {
            continue;
          }
          if (entry.host === undefined || entry.repo_url === undefined) {
            return { kind: "unproven" };
          }
          const name = await this.ownSkillName(root, entry, file, target.roots);
          return name === null ? { kind: "foreign" } : { kind: "own", name };
        }
      }
    }
    return { kind: "none" };
  }

  private async ownSkillName(
    root: string,
    entry: LockfileEntry,
    file: string,
    roots: ToolRoots,
  ): Promise<string | null> {
    const name = recordedSkillName(entry, file, roots);
    if (name === null || !isValidSkillSlug(name)) {
      return null;
    }
    const facts = await this.deps.git.readFacts(root).catch(() => null);
    const origin =
      facts == null || facts.originUrl === null
        ? null
        : parseGitOrigin(facts.originUrl);
    if (
      origin === null ||
      origin.host !== entry.host ||
      origin.ownerRepo !== entry.repo_url
    ) {
      return null;
    }
    return (await this.deps.fs.exists(join(root, HARNESS_SKILLS_DIR, name)))
      ? name
      : null;
  }

  private async readEntries(lockfilePath: string): Promise<LockfileEntry[]> {
    const raw = await this.deps.fs.readFile(lockfilePath).catch(() => null);
    if (raw === null) {
      return [];
    }
    const parsed = parseLockfile(raw, this.deps.platform);
    return parsed.ok ? parsed.entries : [];
  }

  // Canonical on both sides: a symlinked home is still one ceiling.
  private async withinHome(source: string): Promise<boolean> {
    try {
      const home = await this.deps.fs.realpath(this.deps.homeRoot());
      return relativeInside(home, source) !== null;
    } catch {
      return false;
    }
  }

  private async judgeName(
    root: string,
    name: string,
  ): Promise<ImportNameBlocker | null> {
    if (!isValidSkillSlug(name)) {
      return "invalid-name";
    }
    return (await this.deps.fs.exists(join(root, HARNESS_SKILLS_DIR, name)))
      ? "name-taken"
      : null;
  }

  private async stampName(payload: string, name: string): Promise<boolean> {
    const manifest = join(payload, "SKILL.md");
    const raw = await this.readManifest(manifest);
    if (raw === null) {
      return false;
    }
    const stamped = rewriteFrontmatterName(raw, name);
    if (stamped === null) {
      return false;
    }
    if (stamped === raw) {
      return true;
    }
    try {
      await this.deps.fs.writeFile(manifest, stamped);
      return true;
    } catch {
      return false;
    }
  }
}

const addBlocker = (
  check: ImportCheck,
): ImportSourceBlocker | ImportNameBlocker | null =>
  check.mode === "update"
    ? "name-taken"
    : (check.sourceBlocker ?? check.nameBlocker);

type Inspected = {
  check: ImportCheck;
  source: string | null;
  workingTree: string | null;
};

type LandPolicy = "single" | "add" | "replace";

const replacesHeld = (
  check: Pick<ImportCheck, "mode" | "nameBlocker">,
): boolean => check.mode === "update" || check.nameBlocker === "name-taken";

type CopyRequest = Pick<
  CopySkillFolderInput,
  "source" | "destinationParent" | "name" | "replaceExisting" | "finalize"
>;

function withinTarget(file: string, roots: ToolRoots): boolean {
  return (
    !isAbsolute(file) ||
    Object.values(roots).some(
      (root) => isAbsolute(root) && relativeBelow(root, file) !== null,
    )
  );
}

function recordedSkillName(
  entry: LockfileEntry,
  file: string,
  roots: ToolRoots,
): string | null {
  if (!isRootPackage(entry)) {
    return claudeSkillName(entry);
  }
  const skill = attributeRootPackageFiles(entry, skillPrefixes(roots)).find(
    (candidate) => `${candidate.prefix}/skills/${candidate.name}` === file,
  );
  return skill?.name ?? null;
}

type Provenance =
  | { kind: "none" }
  | { kind: "foreign" }
  | { kind: "unproven" }
  | { kind: "own"; name: string };
