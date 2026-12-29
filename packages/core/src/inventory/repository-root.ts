import { runGit } from "../git/run-git-text";

export const isRepositoryRoot = async (folder: string): Promise<boolean> => {
  const answer = await runGit(folder, [
    "rev-parse",
    "--is-inside-work-tree",
    "--show-prefix",
  ]);
  return answer.ok && answer.stdout === "true";
};
