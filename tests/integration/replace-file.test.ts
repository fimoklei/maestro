import {
  chmod,
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  rm,
  rmdir,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeFileSystem } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { realForm } from "../helpers/real-form";

const onWindows = process.platform === "win32";

describe("replacing a file", () => {
  const fs = new NodeFileSystem(process.platform);
  let root: string;
  let path: string;

  beforeEach(async () => {
    root = await realForm(await mkdtemp(join(tmpdir(), "maestro-replace-")));
    path = `${root}/config.json`;
  });

  afterEach(async () => {
    await chmod(path, 0o666).catch(() => {});
    await rm(root, { recursive: true, force: true });
  });

  it("lets many writes to one file run at once, time after time", async () => {
    const texts = Array.from({ length: 12 }, (_, index) => `text ${index}`);

    for (let round = 0; round < 20; round++) {
      await Promise.all(texts.map((text) => fs.writeFile(path, text)));

      expect(texts).toContain(await readFile(path, "utf8"));
    }
    expect(await readdir(root)).toEqual(["config.json"]);
  });

  it("leaves no other file behind when it cannot replace the path", async () => {
    await mkdir(path);

    await expect(fs.writeFile(path, "new")).rejects.toThrow(
      /EPERM|EISDIR|ENOTEMPTY|EEXIST/,
    );

    expect(await readdir(root)).toEqual(["config.json"]);
  });

  it.runIf(onWindows)(
    "waits on Windows for another program to let go of the file",
    async () => {
      await writeFile(path, "old");
      const held = await open(path, "r");
      const release = new Promise((done) => setTimeout(done, 30)).then(() =>
        held.close(),
      );

      await Promise.all([fs.writeFile(path, "new"), release]);

      expect(await readFile(path, "utf8")).toBe("new");
    },
  );

  it.runIf(onWindows)(
    "fails on Windows with the error of a read-only file, instead of trying on",
    async () => {
      await writeFile(path, "old");
      await chmod(path, 0o444);
      const start = performance.now();

      await expect(fs.writeFile(path, "new")).rejects.toMatchObject({
        code: "EPERM",
        syscall: "rename",
      });

      expect(performance.now() - start).toBeLessThan(5_000);
      expect(await readFile(path, "utf8")).toBe("old");
      expect(await readdir(root)).toEqual(["config.json"]);
    },
  );

  it.runIf(onWindows)(
    "lets the next write through on Windows after one fails",
    async () => {
      await mkdir(path);
      const writes = [fs.writeFile(path, "a"), fs.writeFile(path, "b")];
      await Promise.race(writes).catch(() => rmdir(path));

      const outcomes = await Promise.allSettled(writes);

      expect(outcomes.map(({ status }) => status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
    },
  );
});
