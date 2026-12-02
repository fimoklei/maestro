import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { type SkillTree, skillTree } from "../skill-content/skill-content";

const FIXTURES = new URL("../../../../tests/fixtures/", import.meta.url);

export const sha = (bytes: Buffer | string) =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

export const releasedFile = (tag: string, name: string) =>
  new URL(`fixture-harness/${tag}/.apm/skills/${name}/SKILL.md`, FIXTURES);

export const releasedBytes = (tag: string, name: string) =>
  readFileSync(releasedFile(tag, name));

export function releasedTree(
  tag: string,
  name: string,
  beside: Record<string, string> = {},
): SkillTree | null {
  const file = releasedFile(tag, name);
  return existsSync(file)
    ? skillTree(
        Object.entries({ "SKILL.md": sha(readFileSync(file)), ...beside }),
      )
    : null;
}
