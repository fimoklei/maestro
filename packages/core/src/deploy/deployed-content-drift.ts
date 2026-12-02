export type DeployedFileHashes = Record<string, string>;

type DeployedDrift = "clean" | "diverged";

export function classifyDeployedDrift(
  lockHashes: DeployedFileHashes,
  liveHashes: DeployedFileHashes,
): DeployedDrift {
  const lockPaths = Object.keys(lockHashes).filter(apmDeploys);
  const livePaths = Object.keys(liveHashes).filter(apmDeploys);

  for (const path of lockPaths) {
    if (liveHashes[path] !== lockHashes[path]) {
      return "diverged";
    }
  }
  for (const path of livePaths) {
    if (!(path in lockHashes)) {
      return "diverged";
    }
  }
  return "clean";
}

const PYTHON_BYTECODE = /\.py[co]$/;

const apmDeploys = (path: string): boolean =>
  !path.split("/").includes("__pycache__") && !PYTHON_BYTECODE.test(path);
