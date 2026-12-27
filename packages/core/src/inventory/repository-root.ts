import { fromSystem } from "../filesystem/path-form";
import { runGit } from "../git/run-git-text";

export const isRepositoryRoot = async (
  realRepoPath: string,
  platform: NodeJS.Platform,
): Promise<boolean> => {
  const toplevel = await runGit(realRepoPath, ["rev-parse", "--show-toplevel"]);
  return toplevel.ok && fromSystem(toplevel.stdout, platform) === realRepoPath;
};
