import { rm } from "node:fs/promises";
import { fromSystem, nameOf, resolveIn } from "../filesystem/path-form";
import type { DeployedCleanupPort, DeployTarget } from "./deploy-skill";
import { deployTargetSubtrees, type SupportedTool } from "./deploy-tools";
import type { DeployedLocation } from "./deployed-location";

export class DeployedCleanupAdapter implements DeployedCleanupPort {
  private readonly deps: {
    location: Pick<DeployedLocation, "treeRoot" | "toolRoots" | "platform">;
  };

  constructor(deps: DeployedCleanupAdapter["deps"]) {
    this.deps = deps;
  }

  async removeSkillTargets(input: {
    target: DeployTarget;
    name: string;
    tools: readonly SupportedTool[];
  }): Promise<void> {
    if (
      input.name !==
        nameOf(fromSystem(input.name, this.deps.location.platform)) ||
      ["", ".", ".."].includes(input.name)
    ) {
      throw new Error("skill name is not a single path segment");
    }
    const root = this.deps.location.treeRoot(input.target);
    const roots = this.deps.location.toolRoots(input.target);
    for (const subtree of deployTargetSubtrees(
      input.name,
      roots,
      input.tools,
    )) {
      await rm(resolveIn(root, subtree), { recursive: true, force: true });
    }
  }
}
