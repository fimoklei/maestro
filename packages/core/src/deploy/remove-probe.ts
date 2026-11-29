import type { LockfileReading } from "../lockfile/lockfile";
import type {
  DeployedContentPort,
  DeployedContentState,
  DeployTarget,
} from "./deploy-skill";
import {
  type GlobalLayout,
  globalFolderPath,
  SUPPORTED_TOOLS,
  type SupportedTool,
} from "./deploy-tools";
import type { WriteReport } from "./write-report";

type RemoveState = "removed" | "not-removed" | "not-confirmed";

const PROBE_STATES: Record<DeployedContentState, RemoveState> = {
  "not-deployed": "removed",
  clean: "not-removed",
  diverged: "not-removed",
  unverifiable: "not-removed",
  "hand-made": "not-removed",
  unreadable: "not-confirmed",
  "lockfile-malformed": "not-confirmed",
};

type ProbeDeps = {
  deployedContent: Pick<DeployedContentPort, "readLockfile" | "classify">;
  globalLayout: () => GlobalLayout;
};

export async function probeReport(
  deps: ProbeDeps,
  target: DeployTarget,
  name: string,
  release: string,
  folders: readonly SupportedTool[] | undefined,
): Promise<WriteReport> {
  const lockfile = await deps.deployedContent.readLockfile(target);
  const places: WriteReport["places"] = [];
  for (const tool of folders ?? SUPPORTED_TOOLS) {
    places.push({
      tool,
      path:
        folders === undefined
          ? null
          : globalFolderPath(tool, deps.globalLayout()),
      detected: true,
      skills: [
        {
          name,
          state: await probeTarget(
            deps.deployedContent,
            target,
            lockfile,
            name,
            [tool],
          ),
        },
      ],
    });
  }
  return { release, places };
}

export async function probeTarget(
  deployedContent: ProbeDeps["deployedContent"],
  target: DeployTarget,
  lockfile: LockfileReading,
  name: string,
  tools?: readonly SupportedTool[],
): Promise<RemoveState> {
  try {
    return PROBE_STATES[
      await deployedContent.classify({
        target,
        name,
        tools,
        lockfile,
      })
    ];
  } catch {
    return "not-confirmed";
  }
}
