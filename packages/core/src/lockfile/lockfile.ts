import { parse } from "yaml";
import { z } from "zod";
import { fromSystem, nameOf } from "../filesystem/path-form";

const lockfileEntrySchema = z.object({
  resolved_ref: z.string(),
  virtual_path: z.string().optional(),
  package_type: z.string().regex(/^[a-z0-9_-]{1,40}$/i),
  host: z.string().optional(),
  repo_url: z.string().optional(),
  deployed_files: z.array(z.string()).optional(),
  deployed_file_hashes: z.record(z.string(), z.string()).optional(),
  skill_subset: z.array(z.string()).optional(),
});

const lockfileSchema = z.object({
  dependencies: z.array(z.unknown()),
  deployments: z.array(z.unknown()).optional(),
});

const deploymentRowSchema = z.object({
  target: z.string(),
  value: z.string(),
});

export type DeploymentRow = z.infer<typeof deploymentRowSchema>;

const namedEntrySchema = z.object({ virtual_path: z.string() });

export type LockfileEntry = z.infer<typeof lockfileEntrySchema>;

export type UnreadableEntry = { virtualPath: string | null };

type LockfileParseResult =
  | {
      ok: true;
      entries: LockfileEntry[];
      unreadable: UnreadableEntry[];
      deployments: DeploymentRow[];
    }
  | { ok: false };

export type LockfileReading = "missing" | LockfileParseResult;

export function parseLockfile(
  raw: string,
  platform: NodeJS.Platform,
): LockfileParseResult {
  const inForm = (path: string) => fromSystem(path, platform);
  let data: unknown;
  try {
    data = parse(raw);
  } catch {
    return { ok: false };
  }

  const parsed = lockfileSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false };
  }

  const entries: LockfileEntry[] = [];
  const unreadable: UnreadableEntry[] = [];
  for (const candidate of parsed.data.dependencies) {
    const entry = lockfileEntrySchema.safeParse(candidate);
    if (entry.success && namesItself(entry.data)) {
      entries.push(withPaths(entry.data, inForm));
      continue;
    }
    const named = namedEntrySchema.safeParse(candidate);
    unreadable.push({
      virtualPath: named.success ? inForm(named.data.virtual_path) : null,
    });
  }
  const deployments = (parsed.data.deployments ?? []).flatMap((candidate) => {
    const row = deploymentRowSchema.safeParse(candidate);
    return row.success ? [{ ...row.data, value: inForm(row.data.value) }] : [];
  });
  return { ok: true, entries, unreadable, deployments };
}

function withPaths(
  entry: LockfileEntry,
  inForm: (path: string) => string,
): LockfileEntry {
  const { virtual_path, deployed_files, deployed_file_hashes } = entry;
  return {
    ...entry,
    ...(virtual_path === undefined
      ? {}
      : { virtual_path: inForm(virtual_path) }),
    ...(deployed_files === undefined
      ? {}
      : { deployed_files: deployed_files.map(inForm) }),
    ...(deployed_file_hashes === undefined
      ? {}
      : {
          deployed_file_hashes: Object.fromEntries(
            Object.entries(deployed_file_hashes).map(([path, hash]) => [
              inForm(path),
              hash,
            ]),
          ),
        }),
  };
}

function namesItself(entry: LockfileEntry): boolean {
  return (
    entry.virtual_path !== undefined ||
    classifyPackageType(entry.package_type) === "package"
  );
}

export function unreadableCovers(
  unreadable: readonly UnreadableEntry[],
  name: string,
): boolean {
  return unreadable.some(
    (entry) => entry.virtualPath === null || nameOf(entry.virtualPath) === name,
  );
}

export type PackageClass =
  | "skill"
  | "package"
  | "unsupported"
  | "invalid"
  | "other";

const UNSUPPORTED_TYPES = new Set(["hybrid", "marketplace_plugin"]);

export function classifyPackageType(packageType: string): PackageClass {
  if (packageType === "claude_skill") {
    return "skill";
  }
  if (packageType === "apm_package") {
    return "package";
  }
  if (packageType === "invalid") {
    return "invalid";
  }
  return UNSUPPORTED_TYPES.has(packageType) ? "unsupported" : "other";
}

export type PackageReading =
  | { kind: "skill"; name: string }
  | { kind: "package" }
  | {
      kind: Exclude<PackageClass, "skill" | "package">;
      packageType: string;
    };

export function readPackage(entry: LockfileEntry): PackageReading {
  const kind = classifyPackageType(entry.package_type);
  if (kind === "skill") {
    return { kind, name: nameOf(entry.virtual_path ?? "") };
  }
  return kind === "package"
    ? { kind }
    : { kind, packageType: entry.package_type };
}

export function claudeSkillName(entry: LockfileEntry): string | null {
  const reading = readPackage(entry);
  return reading.kind === "skill" ? reading.name : null;
}
