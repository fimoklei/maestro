import { segmentsOf } from "../filesystem/path-form";

const OPERATING_SYSTEM_FILE_PATTERNS = [
  ".DS_Store",
  "._*",
  "Thumbs.db",
  "desktop.ini",
] as const;

const APM_PIN_MARKER = ".apm-pin";
const PYTHON_BYTECODE = /\.py[co]$/;

const isOperatingSystemFile = (name: string): boolean =>
  OPERATING_SYSTEM_FILE_PATTERNS.some((pattern) =>
    pattern.endsWith("*")
      ? name.startsWith(pattern.slice(0, -1))
      : name === pattern,
  );

const isNonContentName = (name: string): boolean =>
  name === ".git" ||
  name === "__pycache__" ||
  name === APM_PIN_MARKER ||
  PYTHON_BYTECODE.test(name) ||
  isOperatingSystemFile(name);

export const isSkillContent = (path: string): boolean =>
  !segmentsOf(path).some(isNonContentName);

const builtByTheRule: unique symbol = Symbol("SkillTree");

export type SkillTree = {
  readonly [builtByTheRule]: true;
  readonly files: ReadonlyMap<string, string>;
};

export function skillTree(
  entries: Iterable<readonly [path: string, hash: string]>,
): SkillTree {
  const files = new Map<string, string>();
  for (const [path, hash] of entries) {
    if (isSkillContent(path)) {
      files.set(path, hash);
    }
  }
  return { [builtByTheRule]: true, files };
}

export function compareSkillTrees(
  one: SkillTree,
  other: SkillTree,
): "same" | "differs" {
  if (one.files.size !== other.files.size) {
    return "differs";
  }
  for (const [path, hash] of one.files) {
    if (other.files.get(path) !== hash) {
      return "differs";
    }
  }
  return "same";
}

export function filesEqualOnlyInLf(
  copy: SkillTree,
  held: SkillTree,
  heldInLf: SkillTree,
): ReadonlyMap<string, string> | null {
  if (copy.files.size !== held.files.size) {
    return null;
  }
  const onlyInLf = new Map<string, string>();
  for (const [path, hash] of copy.files) {
    if (held.files.get(path) === hash) {
      continue;
    }
    if (heldInLf.files.get(path) !== hash) {
      return null;
    }
    onlyInLf.set(path, hash);
  }
  return onlyInLf;
}

export const sameApartFromCrlf = (
  held: SkillTree,
  copy: SkillTree,
  copyInLf: SkillTree,
): boolean => filesEqualOnlyInLf(held, copy, copyInLf) !== null;

export const containsFiles = (
  tree: SkillTree,
  files: ReadonlyMap<string, string>,
): boolean => [...files].every(([path, hash]) => tree.files.get(path) === hash);

export const fileCount = (tree: SkillTree): number => tree.files.size;

export const operatingSystemGitignore = (): string =>
  `${OPERATING_SYSTEM_FILE_PATTERNS.join("\n")}\n`;

export const operatingSystemFileList = (): string => {
  const quoted = OPERATING_SYSTEM_FILE_PATTERNS.map(
    (pattern) => `\`${pattern}\``,
  );
  return `${quoted.slice(0, -1).join(", ")} and ${quoted.at(-1)}`;
};
