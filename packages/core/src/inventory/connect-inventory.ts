import { parseGitOrigin } from "../deploy/git-origin";
import { inComparableCase } from "../filesystem/letter-case";
import { join, relativeInside } from "../filesystem/path-form";
import type { ConfigStore } from "../registry/config-store";
import type { FileSystemPort } from "../registry/file-system";
import {
  normalizeRepoPathInput,
  type RepoPathError,
  validateRepoPath,
} from "../registry/repo-path";
import type { CloneFailure } from "./classify-clone-failure";
import type { CloneRepositoryPort } from "./clone-repository";
import { type ConnectInputError, classifyConnectInput } from "./connect-input";
import { HARNESS_MANIFEST } from "./harness-layout";
import type { HeadProbe } from "./head-commit";
import type { ScaffoldOffers } from "./scaffold-offers";

export type ConnectInventoryError =
  | RepoPathError
  | ConnectInputError
  | CloneFailure
  | "invalid-parent"
  | "destination-occupied"
  | "destination-partial-clone"
  | "clone-in-progress"
  | "not-an-inventory"
  | "not-a-folder-path"
  | "scaffoldable"
  | "no-usable-origin"
  | "no-default-branch";

export type ConnectOutcome = "found" | "joined" | "scaffolded";

export type ConnectInventoryResult =
  | { ok: true; outcome: ConnectOutcome; inventoryPath: string }
  | { ok: false; error: "scaffoldable"; scaffoldPath: string }
  | { ok: false; error: Exclude<ConnectInventoryError, "scaffoldable"> };

export class ConnectInventory {
  private readonly fs: FileSystemPort;
  private readonly platform: NodeJS.Platform;
  private readonly store: ConfigStore;
  private readonly originUrl: (path: string) => Promise<string | null>;
  private readonly defaultBranch: (path: string) => Promise<string | null>;
  private readonly isRepositoryRoot: (path: string) => Promise<boolean>;
  private readonly probeHead: (path: string) => Promise<HeadProbe>;
  private readonly homeRoot: () => string;
  private readonly cloneRepository: CloneRepositoryPort;
  private readonly offers: ScaffoldOffers;
  private readonly cloning = new Set<string>();

  constructor(deps: {
    fs: FileSystemPort;
    platform: NodeJS.Platform;
    store: ConfigStore;
    originUrl: (path: string) => Promise<string | null>;
    defaultBranch: (path: string) => Promise<string | null>;
    isRepositoryRoot: (path: string) => Promise<boolean>;
    probeHead: (path: string) => Promise<HeadProbe>;
    homeRoot: () => string;
    clone: CloneRepositoryPort;
    offers: ScaffoldOffers;
  }) {
    this.fs = deps.fs;
    this.platform = deps.platform;
    this.store = deps.store;
    this.originUrl = deps.originUrl;
    this.defaultBranch = deps.defaultBranch;
    this.isRepositoryRoot = deps.isRepositoryRoot;
    this.probeHead = deps.probeHead;
    this.homeRoot = deps.homeRoot;
    this.cloneRepository = deps.clone;
    this.offers = deps.offers;
  }

  async connect(
    input: string,
    options: { parent?: string; localOnly?: boolean } = {},
  ): Promise<ConnectInventoryResult> {
    const route = classifyConnectInput(input);
    if (options.localOnly && !(route.ok && route.kind === "path")) {
      return { ok: false, error: "not-a-folder-path" };
    }
    if (!route.ok) {
      return { ok: false, error: route.error };
    }
    if (route.kind === "path") {
      return this.connectDirectory(input, "found");
    }

    const parent = await this.resolveParent(options.parent);
    if (parent === null) {
      return { ok: false, error: "invalid-parent" };
    }

    const destination = join(parent, route.repoName);
    if (this.cloning.has(destination)) {
      return { ok: false, error: "clone-in-progress" };
    }
    this.cloning.add(destination);
    try {
      return await this.cloneInto(destination, route);
    } finally {
      this.cloning.delete(destination);
    }
  }

  private async cloneInto(
    destination: string,
    route: { url: string; ownerRepo: string },
  ): Promise<ConnectInventoryResult> {
    const state = await this.classifyDestination(destination, route.ownerRepo);
    if (state === "occupied") {
      return { ok: false, error: "destination-occupied" };
    }
    if (state === "partial-clone") {
      return { ok: false, error: "destination-partial-clone" };
    }
    if (state === "same-origin") {
      return this.connectDirectory(destination, "found");
    }

    const cloned = await this.cloneRepository.clone(route.url, destination);
    if (cloned !== "cloned") {
      return { ok: false, error: cloned };
    }
    return this.connectDirectory(destination, "joined");
  }

  private async classifyDestination(
    destination: string,
    ownerRepo: string,
  ): Promise<"free" | "same-origin" | "partial-clone" | "occupied"> {
    if (!(await this.fs.exists(destination))) {
      return "free";
    }
    // Entry, not target: cloning through a symlink would write outside the parent.
    if (!(await this.fs.isDirectoryEntry(destination))) {
      return "occupied";
    }

    if (!(await this.fs.exists(join(destination, ".git")))) {
      const entries = await this.fs
        .listRawEntries(destination)
        .catch(() => null);
      return entries?.length === 0 ? "free" : "occupied";
    }

    const head = await this.probeHead(destination);
    if (head === "unknown") {
      return "occupied";
    }

    const origin = await this.originUrl(destination);
    const parsed = origin === null ? null : parseGitOrigin(origin);
    if (parsed?.ownerRepo.toLowerCase() !== ownerRepo.toLowerCase()) {
      return "occupied";
    }
    return head === "commit" ? "same-origin" : "partial-clone";
  }

  private async resolveParent(chosen?: string): Promise<string | null> {
    const rawHome = this.homeRoot();
    const home = await this.fs.realpath(rawHome).catch(() => rawHome);
    if (chosen === undefined) {
      return home;
    }
    const normalized = normalizeRepoPathInput(chosen, this.platform);
    if (
      !normalized.ok ||
      (!this.mayBeInside(home, normalized.path) &&
        !this.mayBeInside(rawHome, normalized.path))
    ) {
      return null;
    }
    const validated = await validateRepoPath(
      normalized.path,
      this.fs,
      this.platform,
    );
    if (!validated.ok) {
      return null;
    }
    return relativeInside(home, validated.path) === null
      ? null
      : validated.path;
  }

  private mayBeInside(folder: string, typed: string): boolean {
    return (
      relativeInside(
        inComparableCase(folder, this.platform),
        inComparableCase(typed, this.platform),
      ) !== null
    );
  }

  private async connectDirectory(
    input: string,
    outcome: ConnectOutcome,
  ): Promise<ConnectInventoryResult> {
    const validated = await validateRepoPath(input, this.fs, this.platform);
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }

    const originUrl = await this.originUrl(validated.path);
    const origin = originUrl === null ? null : parseGitOrigin(originUrl);

    const manifest = join(validated.path, HARNESS_MANIFEST);
    if (!(await this.fs.isFileEntry(manifest))) {
      if (origin === null || !(await this.isRepositoryRoot(validated.path))) {
        return { ok: false, error: "not-an-inventory" };
      }
      this.offers.offer(validated.path);
      return { ok: false, error: "scaffoldable", scaffoldPath: validated.path };
    }

    if (origin === null) {
      return { ok: false, error: "no-usable-origin" };
    }

    if ((await this.defaultBranch(validated.path)) === null) {
      return { ok: false, error: "no-default-branch" };
    }

    await this.store.update((config) => ({
      config: { ...config, inventoryPath: validated.path },
    }));
    return { ok: true, outcome, inventoryPath: validated.path };
  }
}
