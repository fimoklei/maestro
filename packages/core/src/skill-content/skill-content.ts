import { createHash } from "node:crypto";
import { textToLf } from "../filesystem/line-endings";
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

type SkillContent<T> = {
  readonly [builtByTheRule]: true;
  readonly files: ReadonlyMap<string, T>;
};

export type SkillTree = SkillContent<string>;

export type FileContent = { readonly exact: string; readonly inLf: string };

export type SkillFiles = SkillContent<FileContent>;

export const skillTree = (
  entries: Iterable<readonly [path: string, hash: string]>,
): SkillTree => skillContent(entries);

export const skillFiles = (
  entries: Iterable<readonly [path: string, content: FileContent]>,
): SkillFiles => skillContent(entries);

function skillContent<T>(
  entries: Iterable<readonly [path: string, value: T]>,
): SkillContent<T> {
  const files = new Map<string, T>();
  for (const [path, value] of entries) {
    if (isSkillContent(path)) {
      files.set(path, value);
    }
  }
  return { [builtByTheRule]: true, files };
}

export function fileContent(bytes: Buffer): FileContent {
  const exact = hashOf(bytes);
  const inLf = textToLf(bytes);
  return { exact, inLf: inLf.equals(bytes) ? exact : hashOf(inLf) };
}

const hashOf = (bytes: Buffer): string =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

export const hasCrlfText = (copy: SkillFiles): boolean =>
  [...copy.files.values()].some(({ exact, inLf }) => exact !== inLf);

export const sameBytes = (one: SkillFiles, other: SkillFiles): boolean =>
  compareSkillTrees(exactTree(one), exactTree(other)) === "same";

export const exactTree = (copy: SkillFiles): SkillTree =>
  skillTree([...copy.files].map(([path, { exact }]) => [path, exact]));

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

export const storedAs = (stored: SkillTree, copy: SkillFiles): boolean =>
  stored.files.size === copy.files.size &&
  [...copy.files].every(([path, { exact, inLf }]) => {
    const hash = stored.files.get(path);
    return hash === exact || hash === inLf;
  });

export async function equalsWorkingSkill(
  copy: SkillFiles,
  working: SkillFiles,
  readStored: () => Promise<SkillTree | null>,
): Promise<boolean> {
  if (sameBytes(copy, working)) {
    return true;
  }
  const stored = await readStored().catch(() => null);
  if (stored === null) {
    return false;
  }
  const asWorking = [...copy.files]
    .filter(([path, { exact, inLf }]) => {
      const held = working.files.get(path);
      return stored.files.has(path)
        ? held?.exact === exact
        : held?.inLf === inLf;
    })
    .map(([path, { exact }]) => [path, exact] as const);
  return storedAs(skillTree([...stored.files, ...asWorking]), copy);
}

export const fileCount = (content: SkillTree | SkillFiles): number =>
  content.files.size;

export const operatingSystemGitignore = (): string =>
  `${OPERATING_SYSTEM_FILE_PATTERNS.join("\n")}\n`;

export const operatingSystemFileList = (): string => {
  const quoted = OPERATING_SYSTEM_FILE_PATTERNS.map(
    (pattern) => `\`${pattern}\``,
  );
  return `${quoted.slice(0, -1).join(", ")} and ${quoted.at(-1)}`;
};
