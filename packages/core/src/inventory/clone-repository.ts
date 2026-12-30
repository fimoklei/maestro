import { randomBytes } from "node:crypto";
import { lstat, mkdir, readdir, rename, rm, rmdir } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { hasErrnoCode, isBusy } from "../filesystem/errno";
import { join, nameOf, parentOf } from "../filesystem/path-form";
import { NON_INTERACTIVE } from "../git/non-interactive";
import { runProcess } from "../process/run-process";
import {
  type CloneFailure,
  classifyCloneFailure,
} from "./classify-clone-failure";

export const STALLED_CLONE_TIMEOUT_MS = 600_000;
const BLOCKED_MOVE_RETRIES = 50;
const BLOCKED_MOVE_PAUSE_MS = 100;
const REMOVAL_RETRIES = 5;

const TEMPORARY_MARK = "~clone-";
const TEMPORARY_ID = /^(\d+)-[\da-f]{6}$/;

export type CloneOutcome = "cloned" | "occupied" | CloneFailure;

export interface CloneRepositoryPort {
  clone(url: string, destination: string): Promise<CloneOutcome>;
}

type LocationState = "absent" | "empty-folder" | "in-use";

const temporaryClonesInUse = new Set<string>();

export class GitCloneAdapter implements CloneRepositoryPort {
  private readonly platform: NodeJS.Platform;

  constructor(platform: NodeJS.Platform) {
    this.platform = platform;
  }

  async clone(url: string, destination: string): Promise<CloneOutcome> {
    const before = await stateOf(destination);
    if (before === "in-use") {
      return "occupied";
    }
    await removeLeftovers(destination);

    const temporary = temporaryCloneFor(destination);
    temporaryClonesInUse.add(temporary);
    try {
      await mkdir(parentOf(destination), { recursive: true });
      await mkdir(temporary);
    } catch {
      temporaryClonesInUse.delete(temporary);
      return "clone-failed";
    }
    try {
      const cloned = await runGitClone(url, temporary);
      return cloned === "cloned"
        ? await this.moveIntoPlace(temporary, destination, before)
        : cloned;
    } catch {
      return "clone-failed";
    } finally {
      await removeTemporaryClone(temporary);
      temporaryClonesInUse.delete(temporary);
    }
  }

  private async moveIntoPlace(
    temporary: string,
    destination: string,
    before: "absent" | "empty-folder",
  ): Promise<"cloned" | "occupied"> {
    const claimed = await claim(destination);
    if (
      !claimed &&
      (before === "absent" || (await stateOf(destination)) !== "empty-folder")
    ) {
      return "occupied";
    }
    try {
      if (this.platform === "win32") {
        await rmdir(destination);
      } else {
        await rename(temporary, destination);
        return "cloned";
      }
    } catch (error) {
      if ((await stateOf(destination)) === "in-use") {
        return "occupied";
      }
      if (claimed) {
        await rmdir(destination).catch(() => {});
      }
      throw error;
    }
    return moveWhenUnblocked(temporary, destination);
  }
}

async function runGitClone(
  url: string,
  folder: string,
): Promise<"cloned" | CloneFailure> {
  const outcome = await runProcess("git", ["clone", "--", url, folder], {
    env: { ...process.env, ...NON_INTERACTIVE },
    timeout: STALLED_CLONE_TIMEOUT_MS,
  });
  return outcome.ok ? "cloned" : classifyCloneFailure(outcome.stderr);
}

async function claim(location: string): Promise<boolean> {
  try {
    await mkdir(location);
    return true;
  } catch (error) {
    if (hasErrnoCode(error, "EEXIST")) {
      return false;
    }
    throw error;
  }
}

async function moveWhenUnblocked(
  from: string,
  to: string,
): Promise<"cloned" | "occupied"> {
  for (let retry = 0; ; retry++) {
    if ((await stateOf(to)) !== "absent") {
      return "occupied";
    }
    try {
      await rename(from, to);
      return "cloned";
    } catch (error) {
      if (!isBusy(error) || retry === BLOCKED_MOVE_RETRIES) {
        throw error;
      }
    }
    await pause(BLOCKED_MOVE_PAUSE_MS);
  }
}

async function stateOf(location: string): Promise<LocationState> {
  try {
    if (!(await lstat(location)).isDirectory()) {
      return "in-use";
    }
    return (await readdir(location)).length === 0 ? "empty-folder" : "in-use";
  } catch (error) {
    return hasErrnoCode(error, "ENOENT") || hasErrnoCode(error, "ENOTDIR")
      ? "absent"
      : "in-use";
  }
}

function temporaryCloneFor(destination: string): string {
  const id = `${process.pid}-${randomBytes(3).toString("hex")}`;
  return `${destination}${TEMPORARY_MARK}${id}`;
}

async function removeLeftovers(destination: string): Promise<void> {
  const folder = parentOf(destination);
  const prefix = `${nameOf(destination)}${TEMPORARY_MARK}`;
  const entries = await readdir(folder, { withFileTypes: true }).catch(
    () => [],
  );
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith(prefix)) {
      continue;
    }
    const maker = TEMPORARY_ID.exec(entry.name.slice(prefix.length))?.[1];
    const path = join(folder, entry.name);
    if (maker !== undefined && !isInUse(path, Number(maker))) {
      await removeTemporaryClone(path);
    }
  }
}

function isInUse(temporary: string, maker: number): boolean {
  return maker === process.pid
    ? temporaryClonesInUse.has(temporary)
    : isRunning(maker);
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return !hasErrnoCode(error, "ESRCH");
  }
}

async function removeTemporaryClone(path: string): Promise<void> {
  await rm(path, {
    recursive: true,
    force: true,
    maxRetries: REMOVAL_RETRIES,
    retryDelay: BLOCKED_MOVE_PAUSE_MS,
  }).catch(() => {});
}
