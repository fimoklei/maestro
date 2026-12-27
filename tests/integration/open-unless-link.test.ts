import {
  copyFile,
  type FileHandle,
  mkdtemp,
  open,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeCopyTreeFs } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openUnlessLink } from "../../packages/core/src/filesystem/open-unless-link";

const CLOSED = -1;

describe("opening a file that a link may replace", () => {
  let root: string;
  let path: string;
  let secret: string;
  let opened: FileHandle | undefined;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "maestro-open-"));
    path = join(root, "skill.md");
    secret = join(root, "secret.md");
    opened = undefined;
    await writeFile(path, "skill");
    await writeFile(secret, "secret");
  });

  afterEach(async () => {
    await opened?.close();
    await rm(root, { recursive: true, force: true });
  });

  const openWith = (swaps: {
    before?: () => Promise<void>;
    after?: () => Promise<void>;
  }) =>
    openUnlessLink(path, async (file) => {
      await swaps.before?.();
      opened = await open(file, "r");
      await swaps.after?.();
      return opened;
    });

  const linkToSecret = async () => {
    await rename(path, join(root, "aside.md"));
    await symlink(secret, path);
  };

  const fileAgain = async () => {
    await rm(path);
    await copyFile(join(root, "aside.md"), path);
  };

  it("opens a file that stays in place", async () => {
    const handle = await openWith({});

    expect(await handle?.readFile("utf8")).toBe("skill");
  });

  it("refuses a link that replaces the file just before the opening", async () => {
    expect(await openWith({ before: linkToSecret })).toBeNull();
    expect(opened?.fd).toBe(CLOSED);
  });

  it("refuses a link that is a file again right after the opening", async () => {
    expect(
      await openWith({ before: linkToSecret, after: fileAgain }),
    ).toBeNull();
    expect(opened?.fd).toBe(CLOSED);
  });

  it("refuses a link that replaces the file right after the opening", async () => {
    expect(await openWith({ after: linkToSecret })).toBeNull();
    expect(opened?.fd).toBe(CLOSED);
  });

  it("closes the file when its path is gone after the opening", async () => {
    expect(
      await openWith({ after: () => rename(path, join(root, "aside.md")) }),
    ).toBeNull();
    expect(opened?.fd).toBe(CLOSED);
  });

  it("opens a file but no link in the copy adapter for Windows", async () => {
    const fs = new NodeCopyTreeFs("win32");
    const file = await fs.openFile(path);
    const text = (await file?.read())?.toString("utf8");
    await file?.close();
    await linkToSecret();

    expect(text).toBe("skill");
    expect(await fs.openFile(path)).toBeNull();
  });
});
