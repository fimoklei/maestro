import { execFile } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  realpath,
  rm,
  stat,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeGitTempTree } from "../helpers/git-fixture";
import { preparedTree } from "../helpers/prepared-tree";

const run = promisify(execFile);

const git = async (cwd: string, ...args: string[]) =>
  (await run("git", args, { cwd })).stdout.trim();

const REWRITTEN_URL = "https://github.com/acme/harness.git";

const LONG_AGO = new Date("2026-01-02T03:04:05.000Z");

const withSlashes = (path: string) => path.replaceAll("\\", "/");

async function throughLink(folder: string): Promise<string> {
  await mkdir(join(folder, "real", "tree"), { recursive: true });
  await symlink(join(folder, "real"), join(folder, "link"), "dir");
  return join(folder, "link", "tree");
}

describe("a prepared tree", { timeout: 30_000 }, () => {
  let first: string;
  let second: string;

  beforeEach(async () => {
    first = await mkdtemp(join(tmpdir(), "maestro-prepared-first-"));
    second = await mkdtemp(join(tmpdir(), "maestro-prepared-second-"));
  });

  afterEach(async () => {
    await removeGitTempTree(first);
    await removeGitTempTree(second);
  });

  describe("built once", () => {
    const prepare = preparedTree();

    it("keeps a change in one copy out of the next", async () => {
      const buildIn = (base: string) => async () => {
        await writeFile(join(base, "note.md"), "as built", "utf8");
      };
      await prepare(first, buildIn(first));
      await writeFile(join(first, "note.md"), "changed by a test", "utf8");

      await prepare(second, async () => {
        throw new Error("built a second time");
      });

      expect(await readFile(join(second, "note.md"), "utf8")).toBe("as built");
    });
  });

  describe("holding a clone and its remote", () => {
    const prepare = preparedTree();

    const buildIn = (base: string) => async () => {
      const remote = join(base, "remote.git");
      const clone = join(base, "clone");
      await run("git", ["init", "--bare", "-b", "main", remote]);
      await run("git", ["clone", remote, clone]);
      await git(clone, "config", "user.email", "test@example.com");
      await git(clone, "config", "user.name", "Test");
      await git(clone, "config", `url.${remote}.insteadOf`, REWRITTEN_URL);
      await git(clone, "config", "remote.slashes.url", withSlashes(remote));
      await git(clone, "config", "remote.rewritten.url", REWRITTEN_URL);
      await writeFile(join(clone, "note.md"), "as built", "utf8");
      await git(clone, "add", ".");
      await git(clone, "commit", "-m", "first");
      await git(clone, "push", "origin", "HEAD:main");
    };

    it.each(["origin", "slashes", "rewritten"])(
      "pushes to the copy's own remote through %s",
      async (name) => {
        await prepare(first, buildIn(first));
        await prepare(second, buildIn(second));

        await git(join(second, "clone"), "push", name, "HEAD:refs/heads/mine");

        expect(await git(join(second, "remote.git"), "branch")).toContain(
          "mine",
        );
        expect(await git(join(first, "remote.git"), "branch")).not.toContain(
          "mine",
        );
      },
    );
  });

  describe("reached through a link", () => {
    const prepare = preparedTree();

    const buildIn = (base: string) => async () => {
      await run("git", ["init", "--bare", "-b", "main", "remote.git"], {
        cwd: base,
      });
      await run("git", ["clone", "remote.git", "clone"], { cwd: base });
    };

    it("points a copy at its own remote when git wrote the real path", async () => {
      const firstTree = await throughLink(first);
      const secondTree = await throughLink(second);
      await prepare(firstTree, buildIn(firstTree));

      await prepare(secondTree, buildIn(secondTree));

      const url = await git(
        join(secondTree, "clone"),
        "config",
        "remote.origin.url",
      );
      expect(await realpath(url)).toBe(
        await realpath(join(secondTree, "remote.git")),
      );
    });
  });

  describe("read by git", () => {
    const prepare = preparedTree();

    const buildIn = (base: string) => async () => {
      await run("git", ["init", base]);
      await writeFile(join(base, "note.md"), "as built", "utf8");
      await utimes(join(base, "note.md"), LONG_AGO, LONG_AGO);
      await symlink("note.md", join(base, "link.md"));
    };

    it("keeps the time a file was last changed", async () => {
      await prepare(first, buildIn(first));

      await prepare(second, buildIn(second));

      expect((await stat(join(second, "note.md"))).mtime).toEqual(LONG_AGO);
    });

    it("keeps a relative link relative", async () => {
      await prepare(first, buildIn(first));

      await prepare(second, buildIn(second));

      expect(await readlink(join(second, "link.md"))).toBe("note.md");
    });
  });

  describe("copied in a later second than its commit", () => {
    const prepare = preparedTree();

    const buildIn = (base: string) => async () => {
      await run("git", ["init", "clone"], { cwd: base });
      const clone = join(base, "clone");
      await git(clone, "config", "user.email", "test@example.com");
      await git(clone, "config", "user.name", "Test");
      await writeFile(join(clone, "same.md"), "as built", "utf8");
      await writeFile(join(clone, "edited.md"), "as built", "utf8");
      await git(clone, "add", ".");
      await git(clone, "commit", "-m", "first");
      await writeFile(join(clone, "edited.md"), "left uncommitted", "utf8");
    };

    it("shows git only the change the build left", async () => {
      await prepare(first, buildIn(first));
      await setTimeout(1_100);

      await prepare(second, buildIn(second));

      expect(
        await git(join(second, "clone"), "diff-files", "--name-only"),
      ).toBe("edited.md");
    });
  });

  describe("stacked on another setup", () => {
    const prepareLower = preparedTree();
    const prepareUpper = preparedTree();

    const prepareBoth = async (base: string) => {
      await prepareLower(base, async () => {
        await writeFile(join(base, "kept.md"), "lower", "utf8");
        await writeFile(join(base, "deleted.md"), "lower", "utf8");
      });
      await prepareUpper(base, async () => {
        await rm(join(base, "deleted.md"));
        await writeFile(join(base, "added.md"), "upper", "utf8");
      });
    };

    it("keeps what the second setup deleted out of the next copy", async () => {
      await prepareBoth(first);

      await prepareBoth(second);

      expect((await readdir(second)).sort()).toEqual(["added.md", "kept.md"]);
    });
  });

  describe("after a failed build", () => {
    const prepare = preparedTree();

    it("builds again for the next test", async () => {
      await expect(
        prepare(first, async () => {
          await writeFile(join(first, "half.md"), "half", "utf8");
          throw new Error("git stopped halfway");
        }),
      ).rejects.toThrow("git stopped halfway");

      await prepare(second, async () => {
        await writeFile(join(second, "whole.md"), "whole", "utf8");
      });

      expect(await readdir(second)).toEqual(["whole.md"]);
    });
  });

  describe("returning facts", () => {
    const prepare = preparedTree<{ head: string; tags: string[] }>();

    const build = async () => ({ head: "3d0f1a9", tags: ["v0.1.0"] });

    it("gives every test the facts of the build, untouched by the one before", async () => {
      const facts = await prepare(first, build);
      facts.tags.push("v0.2.0");

      expect(await prepare(second, build)).toEqual({
        head: "3d0f1a9",
        tags: ["v0.1.0"],
      });
    });
  });

  describe.each<[string, (path: string) => string | Promise<string>]>([
    ["as the system writes it", (path) => path],
    ["with slashes", withSlashes],
    ["as its real path", (path) => realpath(path)],
  ])("returning a path %s", (_, spell) => {
    const prepare = preparedTree<{ roots: string[] }>();

    it("refuses it and keeps nothing", async () => {
      const base = await throughLink(first);

      await expect(
        prepare(base, async () => ({ roots: [await spell(base)] })),
      ).rejects.toThrow("a path of the tree it built");

      expect(await prepare(second, async () => ({ roots: ["none"] }))).toEqual({
        roots: ["none"],
      });
    });
  });
});
