import type { LockfileReading } from "../lockfile/lockfile";
import type { DeployedContentPort, DeployTarget } from "./deploy-skill";
import {
  type GlobalLayout,
  globalFolderPath,
  type SupportedTool,
} from "./deploy-tools";
import { formerFolderPath } from "./former-claude-folders";
import type { CopyVerdict, LocalCopyCheck } from "./local-copy-guard";
import { probeTarget } from "./remove-probe";

export type RemoveWarning = "cannot-verify-local-edits" | "check-did-not-run";

const GUARD_WARNINGS: Partial<Record<CopyVerdict, RemoveWarning>> = {
  unverified: "cannot-verify-local-edits",
  unreadable: "check-did-not-run",
  "lockfile-malformed": "check-did-not-run",
};

export type RemoveToolCheck = {
  tool: SupportedTool;
  path: string;
  detected: boolean;
  former?: true;
  warning: RemoveWarning | null;
};

export type KeptUnverifiedCopy = { name: string; folders: string[] };

export type RemoveCheck = (
  | { scope: "repo"; warning: RemoveWarning | null }
  | { scope: "global"; tools: readonly RemoveToolCheck[] }
) & { keptUnverified?: readonly KeptUnverifiedCopy[] };

export const repoCheck = (copies: LocalCopyCheck): RemoveCheck => ({
  scope: "repo",
  warning: GUARD_WARNINGS[copies.findings[0]?.verdict ?? "unreadable"] ?? null,
});

export async function globalFolderChecks(
  deps: {
    deployedContent: Pick<DeployedContentPort, "readLockfile" | "classify">;
    globalLayout: () => GlobalLayout;
  },
  removal: { target: DeployTarget; name: string },
  detected: readonly SupportedTool[],
  copies: LocalCopyCheck,
): Promise<RemoveToolCheck[]> {
  const lockfile: LockfileReading = await deps.deployedContent.readLockfile(
    removal.target,
  );
  const checks: RemoveToolCheck[] = [];
  for (const finding of copies.findings) {
    if (finding.tool === null) {
      continue;
    }
    if (finding.deployRoot !== undefined) {
      checks.push({
        tool: finding.tool,
        path: formerFolderPath(finding.deployRoot),
        detected: false,
        former: true,
        warning: GUARD_WARNINGS[finding.verdict] ?? null,
      });
      continue;
    }
    const isDetected = detected.includes(finding.tool);
    if (
      !isDetected &&
      (await probeTarget(
        deps.deployedContent,
        removal.target,
        lockfile,
        removal.name,
        [finding.tool],
      )) === "removed"
    ) {
      continue;
    }
    checks.push({
      tool: finding.tool,
      path: globalFolderPath(finding.tool, deps.globalLayout()),
      detected: isDetected,
      warning: GUARD_WARNINGS[finding.verdict] ?? null,
    });
  }
  return checks;
}
