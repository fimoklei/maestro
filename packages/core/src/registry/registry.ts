import { fromSystem, join } from "../filesystem/path-form";
import type { ConfigStore, MaestroConfig } from "./config-store";
import type { FileSystemPort } from "./file-system";
import { type RepoPathError, validateRepoPath } from "./repo-path";

export type RegisteredRepo = { path: string };

export type RepoStatus = "ready" | "folder-missing" | "not-a-git-repo";
export type RegistryEntry = RegisteredRepo & { status: RepoStatus };

export type RegisterError =
  | RepoPathError
  | "central-inventory"
  | "not-a-git-repo"
  | "already-registered";

type CheckResult =
  | { ok: true; path: string }
  | { ok: false; error: RegisterError };

type RegisterResult =
  | { ok: true; repos: RegisteredRepo[] }
  | { ok: false; error: RegisterError };

type UnregisterResult =
  | { ok: true; repos: RegisteredRepo[] }
  | { ok: false; error: "not-registered" };

export class Registry {
  private readonly fs: FileSystemPort;
  private readonly store: ConfigStore;
  private readonly platform: NodeJS.Platform;
  private readonly resolveCentralInventoryPath: (
    config: MaestroConfig,
  ) => Promise<string | undefined> | string | undefined;
  constructor(deps: {
    fs: FileSystemPort;
    store: ConfigStore;
    platform: NodeJS.Platform;
    resolveCentralInventoryPath: (
      config: MaestroConfig,
    ) => Promise<string | undefined> | string | undefined;
  }) {
    this.fs = deps.fs;
    this.store = deps.store;
    this.platform = deps.platform;
    this.resolveCentralInventoryPath = deps.resolveCentralInventoryPath;
  }

  async list(): Promise<RegisteredRepo[]> {
    return (await this.store.read()).repos;
  }

  async listWithStatus(): Promise<RegistryEntry[]> {
    const repos = await this.list();
    return Promise.all(
      repos.map(async (repo) => ({
        ...repo,
        status: await this.statusOf(repo.path),
      })),
    );
  }

  private async statusOf(path: string): Promise<RepoStatus> {
    const isFolder = await this.fs.isDirectory(path).catch(() => false);
    if (!isFolder) {
      return "folder-missing";
    }
    return (await this.isGitRepo(path)) ? "ready" : "not-a-git-repo";
  }

  private isGitRepo(path: string): Promise<boolean> {
    return this.fs.exists(join(path, ".git"));
  }

  async resolveRegistered(input: string): Promise<RegisteredRepo | undefined> {
    let real: string;
    try {
      real = await this.fs.realpath(fromSystem(input, this.platform));
    } catch {
      return undefined;
    }
    const { repos } = await this.store.read();
    return repos.find((repo) => repo.path === real);
  }

  async isRegistered(input: string): Promise<boolean> {
    return (await this.resolveRegistered(input)) !== undefined;
  }

  async check(input: string): Promise<CheckResult> {
    return this.checkAgainst(input, await this.store.read());
  }

  private async checkAgainst(
    input: string,
    config: MaestroConfig,
  ): Promise<CheckResult> {
    const validated = await validateRepoPath(input, this.fs, this.platform);
    if (!validated.ok) {
      return validated;
    }
    if (config.repos.some((repo) => repo.path === validated.path)) {
      return { ok: false, error: "already-registered" };
    }
    const inventoryPath = await this.resolveCentralInventoryPath(config);
    if (inventoryPath !== undefined) {
      const canonicalInventoryPath = await this.fs
        .realpath(inventoryPath)
        .catch(() => inventoryPath);
      if (validated.path === canonicalInventoryPath) {
        return { ok: false, error: "central-inventory" };
      }
    }
    if (!(await this.isGitRepo(validated.path))) {
      return { ok: false, error: "not-a-git-repo" };
    }
    return validated;
  }

  async register(input: string): Promise<RegisterResult> {
    return this.store.update<RegisterResult>(async (config) => {
      const checked = await this.checkAgainst(input, config);
      if (!checked.ok) {
        return { result: checked };
      }
      const next = [...config.repos, { path: checked.path }];

      return {
        config: { ...config, repos: next },
        result: { ok: true, repos: next },
      };
    });
  }

  async unregister(input: string): Promise<UnregisterResult> {
    const path = fromSystem(input, this.platform);
    return this.store.update<UnregisterResult>(async (config) => {
      if (!config.repos.some((repo) => repo.path === path)) {
        return { result: { ok: false, error: "not-registered" } };
      }
      const next = config.repos.filter((repo) => repo.path !== path);
      return {
        config: { ...config, repos: next },
        result: { ok: true, repos: next },
      };
    });
  }
}
