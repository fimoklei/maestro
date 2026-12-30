import { execFile, spawnSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { GitCloneAdapter } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  removeGitTempTree,
  stubGitConfig,
  writeGitCommand,
} from "../helpers/git-fixture";
import { preparedTree } from "../helpers/prepared-tree";
import { realForm } from "../helpers/real-form";

const run = promisify(execFile);

const IDENTITY = {
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
};

describe("cloning a repository to a location", () => {
  let base: string;
  let remote: string;
  let owner: string;
  let location: string;

  const prepare = preparedTree();
  const clone = () =>
    new GitCloneAdapter(process.platform).clone(remote, location);

  beforeEach(async () => {
    base = await realForm(await mkdtemp(join(tmpdir(), "maestro-clone-")));
    remote = `${base}/remote.git`;
    owner = `${base}/harnesses/acme`;
    location = `${owner}/harness`;
    await prepare(base, async () => {
      const seed = join(base, "seed");
      const git = (...args: string[]) =>
        run("git", args, { env: { ...process.env, ...IDENTITY } });
      await git("init", "--bare", "-b", "main", remote);
      await git("init", "-b", "main", seed);
      await writeFile(join(seed, "apm.yml"), "dependencies: []\n", "utf8");
      await git("-C", seed, "add", ".");
      await git("-C", seed, "commit", "-m", "harness");
      await git("-C", seed, "push", remote, "main");
    });
    stubGitConfig([["core.autocrlf", "false"]]);
  });

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  async function whileCloning(lines: string[]) {
    const hooks = join(base, "hooks");
    await mkdir(hooks, { recursive: true });
    await writeGitCommand(hooks, "post-checkout", lines);
    stubGitConfig([["core.hooksPath", hooks]]);
  }

  async function expectFinishedClone() {
    expect(await readFile(join(location, "apm.yml"), "utf8")).toBe(
      "dependencies: []\n",
    );
    const { stdout } = await run("git", [
      "-C",
      location,
      "status",
      "--porcelain",
    ]);
    expect(stdout).toBe("");
  }

  async function writeFolder(path: string) {
    await mkdir(path, { recursive: true });
    await writeFile(join(path, "notes.txt"), "mine\n", "utf8");
  }

  const endedProcess = () =>
    spawnSync(process.execPath, ["-e", ""], { windowsHide: true }).pid;

  it("keeps the location absent until the clone is complete", async () => {
    await whileCloning([
      `if [ -e "${location}" ]; then echo present; else echo absent; fi > "${base}/seen"`,
    ]);

    expect(await clone()).toBe("cloned");

    expect(await readFile(join(base, "seen"), "utf8")).toBe("absent\n");
    await expectFinishedClone();
    expect(await readdir(owner)).toEqual(["harness"]);
  });

  it("fills an empty folder that was at the location before it started", async () => {
    await mkdir(location, { recursive: true });

    expect(await clone()).toBe("cloned");

    await expectFinishedClone();
  });

  it("waits for a program that still uses the clone when it is complete", async () => {
    await whileCloning(["sleep 1 > /dev/null 2>&1 &"]);

    expect(await clone()).toBe("cloned");

    await expectFinishedClone();
    expect(await readdir(owner)).toEqual(["harness"]);
  });

  it("leaves nothing behind when a clone fails, and works on the next attempt", async () => {
    await whileCloning(["exit 1"]);

    expect(await clone()).toBe("clone-failed");
    expect(await readdir(owner)).toEqual([]);

    await whileCloning(["exit 0"]);
    expect(await clone()).toBe("cloned");
    await expectFinishedClone();
  });

  it("reports a clone it has no folder for as failed", async () => {
    await mkdir(join(owner, ".."), { recursive: true });
    await writeFile(owner, "mine\n", "utf8");

    expect(await clone()).toBe("clone-failed");
    expect(await readFile(owner, "utf8")).toBe("mine\n");
  });

  describe("something lands at the location during the clone", () => {
    it.each([
      {
        name: "a folder with files",
        land: 'mkdir "$L"; echo mine > "$L/notes.txt"',
        content: () => readFile(join(location, "notes.txt"), "utf8"),
        untouched: "mine\n",
      },
      {
        name: "an empty folder",
        land: 'mkdir "$L"',
        content: () => readdir(location),
        untouched: [],
      },
      {
        name: "a file",
        land: 'echo mine > "$L"',
        content: () => readFile(location, "utf8"),
        untouched: "mine\n",
      },
    ])("reports $name as occupied and leaves it", async (landing) => {
      await whileCloning([`L="${location}"`, landing.land]);

      expect(await clone()).toBe("occupied");

      expect(await landing.content()).toEqual(landing.untouched);
      expect(await readdir(owner)).toEqual(["harness"]);
    });
  });

  it("refuses a location that is already in use without cloning", async () => {
    await writeFolder(location);

    expect(await clone()).toBe("occupied");

    expect(await readdir(location)).toEqual(["notes.txt"]);
    expect(await readdir(owner)).toEqual(["harness"]);
  });

  describe("what an earlier attempt left", () => {
    const leftover = (pid: number | undefined, repository = "harness") =>
      `${owner}/${repository}~clone-${pid}-0a1b2c`;

    it("removes the unfinished clone of a Maestro that stopped", async () => {
      const left = leftover(endedProcess());
      await run("git", ["init", "--bare", left]);
      await writeFile(join(left, "packed"), "x", { mode: 0o444 });

      expect(await clone()).toBe("cloned");

      expect(await readdir(owner)).toEqual(["harness"]);
      await expectFinishedClone();
    });

    it("removes what an attempt of this Maestro could not remove", async () => {
      await writeFolder(leftover(process.pid));

      expect(await clone()).toBe("cloned");

      expect(await readdir(owner)).toEqual(["harness"]);
    });

    it("keeps the unfinished clone of another Maestro that still runs", async () => {
      const running = leftover(process.ppid);
      await writeFolder(running);

      expect(await clone()).toBe("cloned");

      expect(await readdir(running)).toEqual(["notes.txt"]);
    });

    it("keeps a clone another attempt is still making", async () => {
      await whileCloning([
        `if [ ! -e "${base}/first" ]; then`,
        `  touch "${base}/first"`,
        `  for i in $(seq 300); do [ -e "${base}/go" ] && break; sleep 0.1; done`,
        "fi",
      ]);
      const first = clone();
      await vi.waitFor(() => readFile(join(base, "first")), 20_000);

      expect(await clone()).toBe("cloned");
      const beside = await readdir(owner);
      await writeFile(join(base, "go"), "");

      expect(beside).toHaveLength(2);
      expect(await first).toBe("occupied");
      expect(await readdir(owner)).toEqual(["harness"]);
      await expectFinishedClone();
    });

    it("keeps finished clones, other repositories' leftovers and unrelated files", async () => {
      const ended = endedProcess();
      const kept = [
        "other",
        "harness-2",
        "harness~backup",
        `harness~clone-${ended}-notes`,
        `other~clone-${ended}-0a1b2c`,
      ];
      for (const name of kept) await writeFolder(`${owner}/${name}`);
      const file = `harness~clone-${ended}-ffffff`;
      await writeFile(join(owner, file), "mine\n", "utf8");
      await writeFolder(leftover(ended));

      expect(await clone()).toBe("cloned");

      expect((await readdir(owner)).sort()).toEqual(
        [...kept, file, "harness"].sort(),
      );
      for (const name of kept) {
        expect(await readdir(`${owner}/${name}`)).toEqual(["notes.txt"]);
      }
    });

    it("never follows a link, beside the clone or inside a leftover", async () => {
      const ended = endedProcess();
      const outside = `${base}/outside`;
      await writeFolder(outside);
      await mkdir(leftover(ended), { recursive: true });
      await symlink(outside, `${leftover(ended)}/inside`, "junction");
      const link = `harness~clone-${ended}-ffffff`;
      await symlink(outside, `${owner}/${link}`, "junction");

      expect(await clone()).toBe("cloned");

      expect(await readdir(outside)).toEqual(["notes.txt"]);
      expect((await readdir(owner)).sort()).toEqual(["harness", link].sort());
    });
  });
});
