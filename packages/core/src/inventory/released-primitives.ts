import type { HarnessObject } from "../harness/harness-primitive";
import type { ReadLatestRelease } from "../harness/latest-release";

export type ReleasedSkill = { name: string; manifest: string | null };

type ReleasedPrompt = { name: string; text: string };

type ReleasedPrimitives = {
  skills: ReleasedSkill[];
  prompts: ReleasedPrompt[] | null;
};

export type ReadReleasedPrimitives = (
  root: string,
) => Promise<ReleasedPrimitives | null>;

type ReleasedPrimitivesGitPort = {
  readPrimitivesAtTag(
    root: string,
    tag: string,
  ): Promise<HarnessObject[] | null>;
  readSkillManifestsAtTag(
    root: string,
    tag: string,
    names: string[],
  ): Promise<Record<string, string | null>>;
  readPromptTextsAtTag(
    root: string,
    tag: string,
    names: string[],
  ): Promise<Record<string, string> | null>;
};

const promptsOf = (
  names: string[],
  texts: Record<string, string>,
): ReleasedPrompt[] | null => {
  const prompts: ReleasedPrompt[] = [];
  for (const name of names) {
    const text = texts[name];
    if (text === undefined) {
      return null;
    }
    prompts.push({ name, text });
  }
  return prompts;
};

export const releasedPrimitivesFromGit =
  (
    git: ReleasedPrimitivesGitPort,
    latestRelease: ReadLatestRelease,
  ): ReadReleasedPrimitives =>
  async (root) => {
    const latest = await latestRelease(root);
    if (!latest.known) {
      return null;
    }
    const { tag } = latest;
    if (tag === null) {
      return { skills: [], prompts: [] };
    }
    const objects = await git.readPrimitivesAtTag(root, tag.name);
    if (objects === null) {
      return null;
    }
    const namesOf = (type: HarnessObject["type"]) =>
      objects.filter((object) => object.type === type).map(({ name }) => name);
    const skillNames = namesOf("skill");
    const promptNames = namesOf("prompt");
    const [manifests, texts] = await Promise.all([
      git.readSkillManifestsAtTag(root, tag.name, skillNames),
      git.readPromptTextsAtTag(root, tag.name, promptNames),
    ]);
    return {
      skills: skillNames.map((name) => ({
        name,
        manifest: manifests[name] ?? null,
      })),
      prompts: texts === null ? null : promptsOf(promptNames, texts),
    };
  };
