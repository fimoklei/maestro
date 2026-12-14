import type { HarnessPrimitiveType } from "@maestro/core";

// The types a target can hold; a prompt is never deployed.
export type DeployableType = "skill" | "hook" | "mcp" | "bundle";

// A row's Type cell: the plain word, no hue and no icon (#987).
export const TYPE_WORD: Record<DeployableType | HarnessPrimitiveType, string> =
  {
    skill: "Skill",
    prompt: "Prompt",
    hook: "Hook",
    mcp: "MCP server",
    bundle: "Bundle",
  };
