import { parseGitOrigin } from "../deploy/git-origin";
import { join } from "../filesystem/path-form";
import type { ConfigStore } from "../registry/config-store";
import type { FileSystemPort } from "../registry/file-system";
import { type RepoPathError, validateRepoPath } from "../registry/repo-path";
import type { CloneFailure } from "./classify-clone-failure";
import type { CloneRepositoryPort } from "./clone-repository";
import {
  type ConnectInputError,
  classifyConnectInput,
  type GitHubAddress,
} from "./connect-input";
import { HARNESS_MANIFEST } from "./harness-layout";
import type { HeadProbe } from "./head-commit";
import type { ScaffoldOffers } from "./scaffold-offers";

export type ConnectInventoryError =
  | RepoPathError
  | ConnectInputError
  | CloneFailure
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
  | { ok: false; error: "destination-occupied"; occupiedPath: string }
  | {
      ok: false;
      error: Exclude<
        ConnectInventoryError,
        "scaffoldable" | "destination-occupied"
      >;
    };

const occupied = (occupiedPath: string) =>
  ({ ok: false, error: "destination-occupied", occupiedPath }) as const;

const ownerRepoKey = ({ owner, repository }: GitHubAddress): string =>
  `${owner}/${repository}`.toLowerCase();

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
    this.offers = deps.offers;
  }

  async connect(
    input: string,
    options: { localOnly?: boolean } = {},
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
    address: GitHubAddress,
  ): Promise<"free" | "same-origin" | "partial-clone" | "occupied"> {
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

    const head = await this.probeHead(destination);
    if (head === "unknown") {
      return "occupied";
    }

    const origin = await this.originUrl(destination);
    const parsed = origin === null ? null : parseGitOrigin(origin);
    if (parsed?.ownerRepo.toLowerCase() !== ownerRepoKey(address)) {
      return "occupied";
    }
    return head === "commit" ? "same-origin" : "partial-clone";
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
