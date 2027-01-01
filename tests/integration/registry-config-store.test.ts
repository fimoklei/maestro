import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeFileSystem } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { realForm } from "../helpers/real-form";

// A throwaway temp dir, never the real ~/.maestro.
describe("registry persistence on a real filesystem", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "maestro-registry-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("resolves realpath and isDirectory against the real disk", async () => {
    const fs = new NodeFileSystem(process.platform);
    const filePath = join(dir, "notes.txt");
    await writeFile(filePath, "hello", "utf8");

    await expect(fs.realpath(dir)).resolves.toBe(await realForm(dir));
    await expect(fs.isDirectory(dir)).resolves.toBe(true);
    await expect(fs.isDirectory(filePath)).resolves.toBe(false);
    await expect(fs.readFile(join(dir, "missing.json"))).resolves.toBeNull();
    await expect(fs.realpath(join(dir, "missing"))).rejects.toThrow();
  });
});
