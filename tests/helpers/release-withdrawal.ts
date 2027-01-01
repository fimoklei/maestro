import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";
import { git, type HarnessStagesApp, useHarnessStages } from "./harness-stages";

export function useReleaseWithdrawal() {
  const stages = useHarnessStages();
  const { writeSkill } = stages;

  const post = (app: HarnessStagesApp, path: string, body: object) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "skill", ...body }),
    });

  const mergeEdit = async () => {
    await writeSkill("tdd", "merged after the release");
    await git(stages.root, "add", ".");
    await git(stages.root, "commit", "-m", "edit tdd");
    await git(stages.root, "push", "origin", "HEAD:main");
  };

  const confirmationOf = async (check: Response) => {
    const body: unknown = await check.json();
    expect(body).toEqual({
      confirmation: expect.any(String),
      withdrawal: expect.objectContaining({
        type: "skill",
        effect: expect.any(String),
      }),
    });
    return (body as { confirmation: string }).confirmation;
  };

  const skillText = () =>
    readFile(join(stages.root, ".apm", "skills", "tdd", "SKILL.md"), "utf8");

  const remoteSkill = async () =>
    (await git(stages.remote, "show", "main:.apm/skills/tdd/SKILL.md")).stdout;

  return { stages, post, mergeEdit, confirmationOf, skillText, remoteSkill };
}
