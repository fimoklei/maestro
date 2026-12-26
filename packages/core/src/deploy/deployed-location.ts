import { join, resolveIn } from "../filesystem/path-form";
import {
  resolveApmGlobalRoot,
  resolveApmScratchCwd,
  resolveHomeDirectory,
} from "../home-directory";
import type { DeployTarget } from "./deploy-skill";
import {
  type GlobalLayout,
  REPO_TOOL_ROOTS,
  resolveGlobalLayout,
  type SupportedTool,
  type ToolRoots,
} from "./deploy-tools";

export class DeployedLocation {
  private readonly env: NodeJS.ProcessEnv;
  private readonly realpath: (path: string) => string;

  private readonly platform: NodeJS.Platform;

  constructor(
    env: NodeJS.ProcessEnv,
    realpath: (path: string) => string,
    platform: NodeJS.Platform,
  ) {
    this.env = env;
    this.realpath = realpath;
    this.platform = platform;
  }

  treeRoot(target: DeployTarget): string {
    return target.kind === "repo"
      ? target.repoPath
      : resolveHomeDirectory(this.env, this.platform);
  }

  globalLayout(): GlobalLayout {
    return resolveGlobalLayout({
      env: this.env,
      platform: this.platform,
      home: resolveHomeDirectory(this.env, this.platform),
      apmCwd: resolveApmScratchCwd(this.env, this.platform),
      realpath: this.realpath,
    });
  }

  toolRoots(target: DeployTarget): ToolRoots {
    return target.kind === "repo" ? REPO_TOOL_ROOTS : this.globalLayout().roots;
  }

  presenceMarkers(): Record<SupportedTool, readonly string[]> {
    const home = resolveHomeDirectory(this.env, this.platform);
    const { markers } = this.globalLayout();
    const inHome = (paths: readonly string[]) =>
      paths.map((path) => resolveIn(home, path));
    return {
      claude: inHome(markers.claude),
      codex: inHome(markers.codex),
    } satisfies Record<SupportedTool, readonly string[]>;
  }

  lockfilePath(target: DeployTarget): string {
    return this.apmRoot(target, "apm.lock.yaml");
  }

  manifestPath(target: DeployTarget): string {
    return this.apmRoot(target, "apm.yml");
  }

  private apmRoot(target: DeployTarget, file: string): string {
    return target.kind === "repo"
      ? join(target.repoPath, file)
      : join(resolveApmGlobalRoot(this.env, this.platform), file);
  }
}
