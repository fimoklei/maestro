import { createHash } from "node:crypto";
import { HARNESS_CATEGORIES_FILE } from "../inventory/harness-layout";
import {
  fileContent,
  type SkillTree,
  skillTree,
} from "../skill-content/skill-content";
import {
  type HarnessObject,
  type HarnessPrimitiveType,
  type PrimitiveRef,
  primitivePath,
  primitivesIn,
} from "./harness-primitive";
import type { ProposalSubject } from "./proposal-subject";
import type { HarnessSkillTree } from "./released-content";

export type Skills = Record<string, string | null>;

export type Prompts = Record<string, string>;

export type Content = {
  skills: Skills;
  prompts: Prompts;
  files: Record<string, string>;
};

export type Commit = Content & {
  parent: string | null;
  author: string;
  rootFiles: string[];
};

export const treeHash = (content: string | null): string =>
  createHash("sha1")
    .update(content ?? "\0no-manifest")
    .digest("hex");

export const blobHash = (text: string): string =>
  createHash("sha1").update(`blob\0${text}`).digest("hex");

export const listedPrompts = (
  prompts: Prompts,
  links: ReadonlySet<string>,
): Prompts => {
  const isListed = ([name, text]: [string, string]) => {
    const mode = links.has(name) ? "120000" : "100644";
    const entry = { mode, type: "blob", hash: blobHash(text) };
    const path = primitivePath({ type: "prompt", name });
    return primitivesIn(new Map([[path, entry]])).length > 0;
  };
  return Object.fromEntries(Object.entries(prompts).filter(isListed));
};

export const treesOf = (skills: Skills): HarnessSkillTree[] =>
  Object.entries(skills).map(([name, content]) => ({
    name,
    treeHash: treeHash(content),
  }));

export const skillFilesOf = (
  skills: Skills,
  hash: string,
): SkillTree | null => {
  const text = Object.values(skills).find(
    (content) => treeHash(content) === hash,
  );
  return typeof text === "string"
    ? skillTree([["SKILL.md", fileContent(Buffer.from(text)).exact]])
    : null;
};

export const hashesOf = (
  content: Pick<Content, "skills" | "prompts">,
  type: HarnessPrimitiveType,
): Record<string, string> =>
  type === "skill"
    ? Object.fromEntries(
        Object.entries(content.skills).map(([name, text]) => [
          name,
          treeHash(text),
        ]),
      )
    : Object.fromEntries(
        Object.entries(content.prompts).map(([name, text]) => [
          name,
          blobHash(text),
        ]),
      );

export const objectsOf = (
  content: Pick<Content, "skills" | "prompts">,
): HarnessObject[] => [
  ...Object.entries(hashesOf(content, "skill")).map(([name, hash]) => ({
    type: "skill" as const,
    name,
    hash,
  })),
  ...Object.entries(hashesOf(content, "prompt")).map(([name, hash]) => ({
    type: "prompt" as const,
    name,
    hash,
  })),
];

export const listFileHash = (content: Content): string | null => {
  const text = content.files[HARNESS_CATEGORIES_FILE];
  return text === undefined ? null : blobHash(text);
};

export const withSubjectsFrom = (
  at: Content,
  source: Content,
  subjects: readonly ProposalSubject[],
): Content => {
  const skills = { ...at.skills };
  const prompts = { ...at.prompts };
  const files = { ...at.files };
  const putBack = (
    map: Record<string, string | null>,
    key: string,
    held: string | null | undefined,
  ) => {
    delete map[key];
    if (held !== undefined) map[key] = held;
  };
  for (const subject of subjects) {
    if (subject.type === "categories") {
      const key = HARNESS_CATEGORIES_FILE;
      putBack(files, key, source.files[key]);
    } else {
      const map = subject.type === "skill" ? skills : prompts;
      putBack(map, subject.name, textOf(source, subject));
    }
  }
  return { skills, prompts, files };
};

export const textOf = (
  content: Pick<Content, "skills" | "prompts">,
  { type, name }: PrimitiveRef,
): string | null | undefined =>
  type === "skill" ? content.skills[name] : content.prompts[name];

export const subjectTextOf = (
  content: Content,
  subject: ProposalSubject,
): string | null | undefined =>
  subject.type === "categories"
    ? content.files[HARNESS_CATEGORIES_FILE]
    : textOf(content, subject);
