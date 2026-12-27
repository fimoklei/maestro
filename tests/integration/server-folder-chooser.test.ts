import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, win32 } from "node:path";
import {
  type FolderChooserPort,
  type HelperOutcome,
  MacosFolderChooser,
  type RunHelper,
  runHelper,
  WindowsFolderChooser,
} from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nodeApp } from "../helpers/node-app";
import { realForm } from "../helpers/real-form";
import { needs } from "../helpers/system-lacks";

const HOSTILE_NAMES = ["it's; $(calc)", `it's "quoted"; $(calc)`];

// The helper is a fake runner, so no real chooser ever opens.
describe("folder chooser HTTP route", () => {
  let home: string;

  beforeEach(async () => {
    home = await realForm(await mkdtemp(join(tmpdir(), "maestro-chooser-")));
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  type Call = {
    file: string;
    args: string[];
    env: NodeJS.ProcessEnv;
    timeout: number;
  };

  function fakeRunner(outcome: Partial<HelperOutcome>) {
    const calls: Call[] = [];
    const run: RunHelper = async (file, args, options) => {
      calls.push({ file, args, env: options.env, timeout: options.timeout });
      return { exitCode: 0, killed: false, stdout: "", stderr: "", ...outcome };
    };
    return { run, calls };
  }

  function macos(run: RunHelper, present = true): FolderChooserPort {
    return new MacosFolderChooser({ run, helperExists: async () => present });
  }

  function makeApp(folderChooser: FolderChooserPort | null) {
    return nodeApp(
      { HOME: home, MAESTRO_HOME: join(home, ".maestro") },
      { folderChooser },
    );
  }

  function choose(app: ReturnType<typeof makeApp>, path: string) {
    return app.request("/api/folder-chooser", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
  }

  async function available(app: ReturnType<typeof makeApp>) {
    const res = await app.request("/api/folder-chooser");
    expect(res.status).toBe(200);
    return ((await res.json()) as { available: boolean }).available;
  }

  it("reports a chooser where the helper is present", async () => {
    expect(await available(makeApp(macos(fakeRunner({}).run)))).toBe(true);
  });

  it("reports no chooser where the helper is missing, and refuses to open one", async () => {
    const { run, calls } = fakeRunner({});
    const app = makeApp(macos(run, false));

    expect(await available(app)).toBe(false);
    const res = await choose(app, home);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "chooser-unavailable" });
    expect(calls).toEqual([]);
  });

  it("reports no chooser on a platform without a helper", async () => {
    const app = makeApp(null);

    expect(await available(app)).toBe(false);
    expect((await choose(app, home)).status).toBe(409);
  });

  it("returns the picked folder, validated like a typed path", async () => {
    const picked = `${home}/Work`;
    await mkdir(picked);
    const { run, calls } = fakeRunner({ stdout: `${picked}/\n` });

    const res = await choose(makeApp(macos(run)), home);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ path: picked });
    expect(calls).toHaveLength(1);
  });

  it.for(HOSTILE_NAMES)(
    "starts the helper by absolute path with a constant script and the start folder as data: %s",
    async (name, context) => {
      if (name.includes('"')) needs(context, "double quotes in a folder name");
      const start = `${home}/${name}`;
      await mkdir(start);
      const first = fakeRunner({});
      const second = fakeRunner({});

      await choose(makeApp(macos(first.run)), start);
      await choose(makeApp(macos(second.run)), home);

      const [call] = first.calls;
      expect(call?.file).toBe("/usr/bin/osascript");
      expect(call?.args).toHaveLength(3);
      expect(call?.args[0]).toBe("-e");
      expect(call?.args[2]).toBe(start);
      expect(call?.args[1]).not.toContain("it's");
      expect(second.calls[0]?.args[1]).toBe(call?.args[1]);
      expect(call?.timeout).toBe(5 * 60 * 1000);
    },
  );

  it("opens on the home folder when the start folder does not exist", async () => {
    const { run, calls } = fakeRunner({});

    await choose(makeApp(macos(run)), join(home, "gone"));
    await choose(makeApp(macos(run)), "relative/path");

    expect(calls.map((call) => call.args[2])).toEqual([home, home]);
  });

  it("reads a cancelled chooser as nothing picked", async () => {
    const { run } = fakeRunner({
      exitCode: 1,
      stderr: "0:98: execution error: User canceled. (-128)\n",
    });

    const res = await choose(makeApp(macos(run)), home);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ path: null });
  });

  it("reads a chooser closed after the time limit as nothing picked", async () => {
    const { run } = fakeRunner({ exitCode: null, killed: true });

    const res = await choose(makeApp(macos(run)), home);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ path: null });
  });

  it.each([
    ["a relative path", "Work/\n"],
    ["a folder that does not exist", "/nonexistent-maestro-folder/\n"],
    ["more than one line", "/tmp/\n/etc/\n"],
    ["nothing at all", ""],
  ])("refuses a returned path that fails validation: %s", async (_, stdout) => {
    const { run } = fakeRunner({ stdout });

    const res = await choose(makeApp(macos(run)), home);

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "chooser-failed" });
  });

  it("refuses a file as the returned path", async () => {
    await writeFile(join(home, "notes.txt"), "x");
    const { run } = fakeRunner({ stdout: `${join(home, "notes.txt")}\n` });

    const res = await choose(makeApp(macos(run)), home);

    expect(res.status).toBe(502);
  });

  it("states any other helper failure from its own table, never the helper's words", async () => {
    const { run } = fakeRunner({
      exitCode: 1,
      stderr: "execution error: secret-token-text (-1700)\n",
    });

    const res = await choose(makeApp(macos(run)), home);

    expect(res.status).toBe(502);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "chooser-failed" });
    expect(text).not.toContain("secret-token-text");
  });

  it("opens one chooser at a time", async () => {
    const releases: ((outcome: HelperOutcome) => void)[] = [];
    let started: () => void = () => {};
    const run: RunHelper = () =>
      new Promise((resolve) => {
        releases.push(resolve);
        started();
      });
    const opened = () =>
      new Promise<void>((resolve) => {
        started = resolve;
      });
    const cancel = { exitCode: 1, killed: false, stdout: "", stderr: "(-128)" };
    const app = makeApp(macos(run));

    const firstOpen = opened();
    const first = choose(app, home);
    await firstOpen;
    const second = await choose(app, home);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: "chooser-busy" });

    releases[0]?.(cancel);
    expect((await first).status).toBe(200);

    const thirdOpen = opened();
    const third = choose(app, home);
    await thirdOpen;
    releases[1]?.(cancel);
    expect((await third).status).toBe(200);
    expect(releases).toHaveLength(2);
  });

  describe("on Windows", () => {
    const POWERSHELL =
      "D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";

    function windows(run: RunHelper, present = true): FolderChooserPort {
      return new WindowsFolderChooser({
        run,
        helperExists: async (path) => present && path === POWERSHELL,
        systemRoot: "D:\\Win",
      });
    }

    it("reports a chooser where Windows PowerShell is present", async () => {
      const { run } = fakeRunner({});

      expect(await available(makeApp(windows(run)))).toBe(true);
      expect(await available(makeApp(windows(run, false)))).toBe(false);
    });

    it("falls back to C:\\Windows when the system root is not absolute", async () => {
      const probed: string[] = [];
      const chooser = new WindowsFolderChooser({
        run: fakeRunner({}).run,
        helperExists: async (path) => {
          probed.push(path);
          return true;
        },
        systemRoot: "Windows",
      });

      await chooser.isPresent();

      expect(probed).toEqual([
        "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
      ]);
    });

    it.for(HOSTILE_NAMES)(
      "starts Windows PowerShell by absolute path with a constant script and the start folder in the environment: %s",
      async (name, context) => {
        if (name.includes('"'))
          needs(context, "double quotes in a folder name");
        const start = `${home}/${name}`;
        await mkdir(start);
        const first = fakeRunner({});
        const second = fakeRunner({});

        await choose(makeApp(windows(first.run)), start);
        await choose(makeApp(windows(second.run)), home);

        const [call] = first.calls;
        expect(call?.file).toBe(POWERSHELL);
        expect(call?.args.slice(0, 4)).toEqual([
          "-NoProfile",
          "-NonInteractive",
          "-STA",
          "-Command",
        ]);
        expect(call?.args).toHaveLength(5);
        expect(call?.args[4]).not.toContain("calc");
        expect(second.calls[0]?.args).toEqual(call?.args);
        expect(call?.env.MAESTRO_CHOOSER_START).toBe(win32.normalize(start));
        expect(second.calls[0]?.env.MAESTRO_CHOOSER_START).toBe(
          win32.normalize(home),
        );
        expect(call?.timeout).toBe(5 * 60 * 1000);
      },
    );

    it("returns the picked folder, validated like a typed path", async () => {
      const picked = `${home}/Work ümlaut 日本`;
      await mkdir(picked);
      const { run } = fakeRunner({ stdout: picked });

      const res = await choose(makeApp(windows(run)), home);

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ path: picked });
    });

    it.each([
      ["a cancel", { exitCode: 2 }],
      ["the time limit", { exitCode: null, killed: true }],
    ])("reads %s as nothing picked", async (_, outcome) => {
      const res = await choose(makeApp(windows(fakeRunner(outcome).run)), home);

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ path: null });
    });

    it.each([
      ["a script error", { exitCode: 1, stderr: "secret-token-text" }],
      ["a missing program", { exitCode: null }],
    ])("states %s from its own table", async (_, outcome) => {
      const res = await choose(makeApp(windows(fakeRunner(outcome).run)), home);

      expect(res.status).toBe(502);
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({ error: "chooser-failed" });
      expect(text).not.toContain("secret-token-text");
    });

    it("refuses a returned path that fails validation", async () => {
      const { run } = fakeRunner({ stdout: join(home, "gone") });

      const res = await choose(makeApp(windows(run)), home);

      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: "chooser-failed" });
    });
  });

  // The one real process in this file, and it opens no chooser.
  describe("the helper runner", () => {
    const node = process.execPath;
    const opts = { env: process.env, timeout: 10_000 };

    it("reports the exit code and output", async () => {
      const outcome = await runHelper(
        node,
        ["-e", "process.stdout.write('/picked'); process.exit(3)"],
        opts,
      );
      expect(outcome).toMatchObject({
        exitCode: 3,
        killed: false,
        stdout: "/picked",
      });
    });

    it("kills a helper at the time limit", async () => {
      const outcome = await runHelper(
        node,
        ["-e", "setTimeout(() => {}, 60000)"],
        {
          ...opts,
          timeout: 200,
        },
      );
      expect(outcome.killed).toBe(true);
    });

    it("reports a missing program without an exit code", async () => {
      const outcome = await runHelper("/nonexistent-maestro-helper", [], opts);
      expect(outcome).toMatchObject({ exitCode: null, killed: false });
    });
  });
});
