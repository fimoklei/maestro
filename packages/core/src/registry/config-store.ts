import { z } from "zod";
import { setAsideCopySchema } from "../deploy/copy-set-aside";
import { SUPPORTED_TOOLS } from "../deploy/deploy-tools";
import { fromSystem } from "../filesystem/path-form";
import { type FileStamp, type FileSystemPort, sameStamp } from "./file-system";

const configSchema = z.object({
  repos: z.array(z.object({ path: z.string() })),
  inventoryPath: z.string().optional(),
  harnessFreshness: z
    .object({
      root: z.string(),
      outcome: z.enum(["fetched", "offline", "fetch-failed"]).nullable(),
      lastFetchedAt: z.iso.datetime().nullable(),
    })
    .optional()
    .catch(undefined),
  targetOperations: z
    .array(
      z.object({
        key: z.string(),
        target: z.discriminatedUnion("kind", [
          z.object({ kind: z.literal("repo"), repoPath: z.string() }),
          z.object({ kind: z.literal("global") }),
        ]),
        harness: z.string(),
        kind: z.enum(["deploy", "remove", "update"]),
        release: z.string(),
        previous: z.array(z.string()),
        desired: z.array(z.string()),
        tools: z.array(z.enum(SUPPORTED_TOOLS)).nullable(),
        setAside: z.array(setAsideCopySchema).optional(),
        startedAt: z.iso.datetime(),
      }),
    )
    .optional()
    .catch(undefined),
  categories: z.unknown().optional(),
});

export type MaestroConfig = z.infer<typeof configSchema>;

function inPathForm(
  config: MaestroConfig,
  platform: NodeJS.Platform,
): MaestroConfig {
  const { inventoryPath, harnessFreshness, targetOperations } = config;
  const form = (path: string) => fromSystem(path, platform);
  return {
    ...config,
    repos: [...new Set(config.repos.map((repo) => form(repo.path)))].map(
      (path) => ({ path }),
    ),
    ...(inventoryPath === undefined
      ? {}
      : { inventoryPath: form(inventoryPath) }),
    ...(harnessFreshness === undefined
      ? {}
      : {
          harnessFreshness: {
            ...harnessFreshness,
            root: form(harnessFreshness.root),
          },
        }),
    ...(targetOperations === undefined
      ? {}
      : {
          targetOperations: targetOperations.map((operation) =>
            operation.target.kind === "repo"
              ? {
                  ...operation,
                  key: form(operation.key),
                  target: {
                    ...operation.target,
                    repoPath: form(operation.target.repoPath),
                  },
                }
              : operation,
          ),
        }),
  };
}

type Mutate<M> = (config: MaestroConfig) => M | Promise<M>;

class ConfigError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ConfigError";
  }
}

type ConfigFs = Pick<FileSystemPort, "readFile" | "writeFile" | "stamp">;

export class ConfigStore {
  private readonly fs: ConfigFs;
  private readonly platform: NodeJS.Platform;
  private readonly resolvePath: () => string;
  private tail: Promise<unknown> = Promise.resolve();
  private remembered:
    | { path: string; stamp: FileStamp; config: MaestroConfig }
    | undefined;

  constructor(deps: {
    fs: ConfigFs;
    platform: NodeJS.Platform;
    configPath: () => string;
  }) {
    this.fs = deps.fs;
    this.platform = deps.platform;
    this.resolvePath = deps.configPath;
  }

  async read(): Promise<MaestroConfig> {
    const configPath = this.resolvePath();
    // Stamped before the read: a write in between leaves a stale stamp, which
    // only costs one extra read later.
    const stamp = await this.fs.stamp(configPath);
    const known = this.remembered;
    if (
      stamp !== null &&
      known !== undefined &&
      known.path === configPath &&
      sameStamp(known.stamp, stamp)
    ) {
      return structuredClone(known.config);
    }
    const config = await this.parse(configPath);
    this.remembered =
      stamp === null ? undefined : { path: configPath, stamp, config };
    return structuredClone(config);
  }

  private async parse(configPath: string): Promise<MaestroConfig> {
    const raw = await this.fs.readFile(configPath);
    if (raw === null) {
      return { repos: [] };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (cause) {
      throw new ConfigError(`Config at ${configPath} is not valid JSON.`, {
        cause,
      });
    }

    const result = configSchema.safeParse(parsed);
    if (!result.success) {
      throw new ConfigError(
        `Config at ${configPath} does not match the expected shape.`,
        { cause: result.error },
      );
    }
    return inPathForm(result.data, this.platform);
  }

  update<T>(mutate: Mutate<{ config?: MaestroConfig; result: T }>): Promise<T>;
  update(mutate: Mutate<{ config?: MaestroConfig }>): Promise<void>;
  async update<T>(
    mutate: Mutate<{ config?: MaestroConfig; result?: T }>,
  ): Promise<T | undefined> {
    const next = this.tail.then(async () => {
      const { config, result } = await mutate(await this.read());
      if (config !== undefined) {
        await this.write(config);
      }
      return result;
    });
    this.tail = next.catch(() => undefined);
    return next;
  }

  async write(config: MaestroConfig): Promise<void> {
    const configPath = this.resolvePath();
    // Dropped first, so a failed write never leaves the old config trusted.
    this.remembered = undefined;
    await this.fs.writeFile(configPath, JSON.stringify(config, null, 2));
  }
}
