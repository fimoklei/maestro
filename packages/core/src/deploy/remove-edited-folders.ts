import {
  type GlobalLayout,
  globalFolderPath,
  type SupportedTool,
} from "./deploy-tools";
import { formerFolderPath } from "./former-claude-folders";
import type { CopyFinding } from "./local-copy-guard";

const editedTools = (findings: readonly CopyFinding[]): SupportedTool[] =>
  findings.flatMap((finding) =>
    finding.verdict === "local-edits" &&
    finding.tool !== null &&
    finding.deployRoot === undefined
      ? [finding.tool]
      : [],
  );

const editedFormerFolders = (findings: readonly CopyFinding[]): string[] =>
  findings.flatMap((finding) =>
    finding.verdict === "local-edits" && finding.deployRoot !== undefined
      ? [formerFolderPath(finding.deployRoot)]
      : [],
  );

export type EditedFolders = {
  folders?: string[];
  notWritten?: string[];
  former?: string[];
};

export function editedFolders(
  findings: readonly CopyFinding[],
  detected: readonly SupportedTool[],
  layout: GlobalLayout,
): EditedFolders {
  const tools = editedTools(findings);
  const notWritten = tools.filter((tool) => !detected.includes(tool));
  const former = editedFormerFolders(findings);
  const pathOf = (tool: SupportedTool) => globalFolderPath(tool, layout);
  const folders = [...tools.map(pathOf), ...former];
  return {
    ...(folders.length === 0 ? {} : { folders }),
    ...(notWritten.length === 0 ? {} : { notWritten: notWritten.map(pathOf) }),
    ...(former.length === 0 ? {} : { former }),
  };
}
