import { parseGitOrigin } from "../deploy/git-origin";
import { join } from "../filesystem/path-form";
import type { ConfigStore } from "../registry/config-store";
import type { FileSystemPort } from "../registry/file-system";
import { type RepoPathError, validateRepoPath } from "../registry/repo-path";
import type { CloneFailure } from "./classify-clone-failure";
import type { CloneRepositoryPort } from "./clone-repository";
import type { CommittedManifest } from "./committed-manifest";
import {
  type ConnectInputError,
  classifyConnectInput,
  type GitHubAddress,
} from "./connect-input";
import { HARNESS_MANIFEST } from "./harness-layout";
import type { HeadProbe } from "./head-commit";
import type { ScaffoldOffer, ScaffoldOffers } from "./scaffold-offers";
import type { CloneUpdate } from "./update-clone";

export type ConnectInventoryError =
  | RepoPathError
  | ConnectInputError
  | CloneFailure
  | "destination-occupied"
  | "clone-differs-from-github"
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
  | { ok: false; error: "destination-occupied"; occupiedPath: string }
  | { ok: false; error: "clone-differs-from-github"; clonePath: string }
  | {
      ok: false;
      error: Exclude<
        ConnectInventoryError,
        "scaffoldable" | "destination-occupied" | "clone-differs-from-github"
      >;
    };

const occupied = (occupiedPath: string) =>
  ({ ok: false, error: "destination-occupied", occupiedPath }) as const;

const differsFromGitHub = (clonePath: string) =>
  ({ ok: false, error: "clone-differs-from-github", clonePath }) as const;

const ownerRepoKey = ({ owner, repository }: GitHubAddress): string =>
  `${owner}/${repository}`.toLowerCase();

type FolderReading =
  | { kind: "harness" | "scaffoldable" | "no-default-branch"; path: string }
  | {
      kind: "refused";
      error: RepoPathError | "not-an-inventory" | "no-usable-origin";
    };

type CloneLocation = { parents: string[]; destination: string };

export class ConnectInventory {
  private readonly fs: FileSystemPort;
  private readonly platform: NodeJS.Platform;
  private readonly store: ConfigStore;
  private readonly originUrl: (path: string) => Promise<string | null>;
  private readonly defaultBranch: (path: string) => Promise<string | null>;
  private readonly isRepositoryRoot: (path: string) => Promise<boolean>;
  private readonly probeHead: (path: string) => Promise<HeadProbe>;
  private readonly maestroHome: () => string;
  private readonly cloneRepository: CloneRepositoryPort;
  private readonly updateClone: (path: string) => Promise<CloneUpdate>;
  private readonly lastKnownGitHubManifest: (
    path: string,
  ) => Promise<CommittedManifest>;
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
    maestroHome: () => string;
    clone: CloneRepositoryPort;
    updateClone: (path: string) => Promise<CloneUpdate>;
    lastKnownGitHubManifest: (path: string) => Promise<CommittedManifest>;
    offers: ScaffoldOffers;
  }) {
    this.fs = deps.fs;
    this.platform = deps.platform;
    this.store = deps.store;
    this.originUrl = deps.originUrl;
    this.defaultBranch = deps.defaultBranch;
    this.isRepositoryRoot = deps.isRepositoryRoot;
    this.probeHead = deps.probeHead;
    this.maestroHome = deps.maestroHome;
    this.cloneRepository = deps.clone;
    this.updateClone = deps.updateClone;
    this.lastKnownGitHubManifest = deps.lastKnownGitHubManifest;
    this.offers = deps.offers;
  }

  async connect(
    input: string,
    options: { localOnly?: boolean } = {},
  ): Promise<ConnectInventoryResult> {
    const route = classifyConnectInput(input, this.platform);
    if (options.localOnly && !(route.ok && route.kind === "path")) {
      return { ok: false, error: "not-a-folder-path" };
    }
    if (!route.ok) {
      return { ok: false, error: route.error };
    }
    if (route.kind === "path") {
      return this.connectDirectory(input, "found");
    }

    const repository = ownerRepoKey(route);
    if (this.cloning.has(repository)) {
      return { ok: false, error: "clone-in-progress" };
    }
    this.cloning.add(repository);
    try {
      return await this.cloneInto(await this.cloneLocation(route), route);
    } finally {
      this.cloning.delete(repository);
    }
  }

  private async cloneInto(
    { parents, destination }: CloneLocation,
    route: GitHubAddress,
  ): Promise<ConnectInventoryResult> {
    const blockedParent = await this.blockedParent(parents);
    if (blockedParent !== null) {
      return occupied(blockedParent);
    }
    const state = await this.classifyDestination(destination, route);
    if (state === "occupied") {
      return occupied(destination);
    }
    if (state === "same-origin") {
      return this.connectExistingClone(destination);
    }

    const cloned = await this.cloneRepository.clone(route.url, destination);
    if (cloned === "occupied") {
      return occupied(destination);
    }
    if (cloned !== "cloned") {
      return { ok: false, error: cloned };
    }
    return this.connectDirectory(destination, "joined");
  }

  private async classifyDestination(
    destination: string,
    address: GitHubAddress,
  ): Promise<"free" | "same-origin" | "occupied"> {
    if (!(await this.fs.exists(destination))) {
      return "free";
    }
    if (!(await this.fs.isDirectoryEntry(destination))) {
      return "occupied";
    }

    if (!(await this.fs.exists(join(destination, ".git")))) {
      const entries = await this.fs
        .listRawEntries(destination)
        .catch(() => null);
      return entries?.length === 0 ? "free" : "occupied";
    }

    if ((await this.probeHead(destination)) === "unknown") {
      return "occupied";
    }

    const origin = await this.originUrl(destination);
    const parsed = origin === null ? null : parseGitOrigin(origin);
    return parsed?.ownerRepo.toLowerCase() === ownerRepoKey(address)
      ? "same-origin"
      : "occupied";
  }

  private async cloneLocation({
    owner,
    repository,
  }: GitHubAddress): Promise<CloneLocation> {
    const configured = this.maestroHome();
    const root = await this.fs.realpath(configured).catch(() => configured);
    const harnesses = join(root, "harnesses");
    const ownerFolder = join(harnesses, owner.toLowerCase());
    return {
      parents: [harnesses, ownerFolder],
      destination: join(ownerFolder, repository.toLowerCase()),
    };
  }

  private async blockedParent(parents: string[]): Promise<string | null> {
    for (const parent of parents) {
      if (
        (await this.fs.exists(parent)) &&
        !(await this.fs.isDirectoryEntry(parent))
      ) {
        return parent;
      }
    }
    return null;
  }

  private async connectExistingClone(
    destination: string,
  ): Promise<ConnectInventoryResult> {
    const local = await this.readFolder(destination);
    if (
      local.kind === "refused" ||
      (local.kind === "harness" &&
        (await this.lastKnownGitHubManifest(local.path)) !== "absent")
    ) {
      return this.connectReading(local, "found");
    }

    const { path } = local;
    const update = await this.updateClone(path);
    switch (update) {
      case "no-commits":
        return this.offerScaffold(path, "no-commits");
      case "no-harness":
        return this.offerScaffold(path, "no-harness");
      case "harness": {
        const updated = await this.readFolder(path);
        return updated.kind === "harness"
          ? this.connectReading(updated, "found")
          : differsFromGitHub(path);
      }
      case "differs":
        return differsFromGitHub(path);
      default:
        return { ok: false, error: update };
    }
  }

  private async connectDirectory(
    input: string,
    outcome: ConnectOutcome,
  ): Promise<ConnectInventoryResult> {
    return this.connectReading(await this.readFolder(input), outcome);
  }

  private async readFolder(input: string): Promise<FolderReading> {
    const validated = await validateRepoPath(input, this.fs, this.platform);
    if (!validated.ok) {
      return { kind: "refused", error: validated.error };
    }
    const { path } = validated;

    const originUrl = await this.originUrl(path);
    const origin = originUrl === null ? null : parseGitOrigin(originUrl);

    if (!(await this.fs.isFileEntry(join(path, HARNESS_MANIFEST)))) {
      return origin === null || !(await this.isRepositoryRoot(path))
        ? { kind: "refused", error: "not-an-inventory" }
        : { kind: "scaffoldable", path };
    }

    if (origin === null) {
      return { kind: "refused", error: "no-usable-origin" };
    }

    return (await this.defaultBranch(path)) === null
      ? { kind: "no-default-branch", path }
      : { kind: "harness", path };
  }

  private async connectReading(
    reading: FolderReading,
    outcome: ConnectOutcome,
  ): Promise<ConnectInventoryResult> {
    switch (reading.kind) {
      case "refused":
        return { ok: false, error: reading.error };
      case "no-default-branch":
        return { ok: false, error: "no-default-branch" };
      case "scaffoldable":
        return this.offerScaffold(reading.path, "github-unread");
      case "harness":
        await this.store.update((config) => ({
          config: { ...config, inventoryPath: reading.path },
        }));
        return { ok: true, outcome, inventoryPath: reading.path };
    }
  }

  private offerScaffold(
    path: string,
    offer: ScaffoldOffer,
  ): ConnectInventoryResult {
    this.offers.offer(path, offer);
    return { ok: false, error: "scaffoldable", scaffoldPath: path };
  }
}
