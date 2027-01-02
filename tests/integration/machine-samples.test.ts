import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  runWithSamples,
  windowsSampler,
} from "../../scripts/with-machine-samples.mjs";

const node = (script: string) => ({
  file: process.execPath,
  args: ["-e", script],
});

describe("a command that runs with machine samples", () => {
  let folder: string;
  let marker: string;
  let printed: string[];
  const print = (line: string) => printed.push(line);

  const mark = () =>
    `require("node:fs").writeFileSync(${JSON.stringify(marker)}, String(process.pid));`;

  const readingSampler = (ending = "") =>
    node(`
      let count = 0;
      const read = () => {
        count += 1;
        const clock = count * 50_000_000;
        console.log(JSON.stringify({
          at: new Date().toISOString(), cores: 4, freeBytes: 2 ** 30,
          cpu: { idle: clock / 2, clock }, disks: [], processes: [],
        }));
        if (count === 3) { ${ending} ${mark()} }
      };
      const timer = setInterval(read, 20);
    `);

  const exitsAfterMarker = (exitCode: number, milliseconds = 200) =>
    node(`
      const timer = setInterval(() => {
        if (!require("node:fs").existsSync(${JSON.stringify(marker)})) return;
        clearInterval(timer);
        setTimeout(() => process.exit(${exitCode}), ${milliseconds});
      }, 20);
    `);

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "maestro-samples-"));
    marker = join(folder, "sampler-pid");
    printed = [];
  });

  afterEach(() => rm(folder, { recursive: true, force: true }));

  it("prints the samples when the command fails, and keeps its exit code", async () => {
    const exitCode = await runWithSamples({
      command: exitsAfterMarker(3),
      sampler: readingSampler(),
      print,
    });

    expect(exitCode).toBe(3);
    expect(printed.join("\n")).toContain("processor 50%");
    expect(printed.join("\n")).not.toContain("Samples are missing");
  });

  it("keeps the samples when the sampler is stopped halfway through a reading", async () => {
    await runWithSamples({
      command: exitsAfterMarker(3),
      sampler: readingSampler(
        "clearInterval(timer); process.stdout.write('{\"at\":'); setInterval(() => {}, 1000);",
      ),
      print,
    });

    expect(printed.join("\n")).toContain("processor 50%");
    expect(printed.join("\n")).not.toContain("Samples are missing");
  });

  it("keeps the samples when one reading lacks a figure", async () => {
    await runWithSamples({
      command: exitsAfterMarker(3),
      sampler: readingSampler(
        "console.log(JSON.stringify({ at: new Date().toISOString(), cores: 4 }));",
      ),
      print,
    });

    expect(printed.join("\n")).toContain("processor 50%");
    expect(printed.join("\n")).toContain("no reading: figures are missing");
  });

  it("prints nothing when the command passes", async () => {
    const exitCode = await runWithSamples({
      command: exitsAfterMarker(0),
      sampler: readingSampler(),
      print,
    });

    expect(exitCode).toBe(0);
    expect(printed).toEqual([]);
  });

  it.each([0, 3])(
    "keeps exit code %i when the sampler cannot start",
    async (code) => {
      const exitCode = await runWithSamples({
        command: node(`process.exit(${code})`),
        sampler: { file: join(folder, "no-such-program"), args: [] },
        print,
      });

      expect(exitCode).toBe(code);
      expect(printed.join("\n").includes("Samples are missing")).toBe(
        code !== 0,
      );
    },
  );

  it("says that samples are missing, and why, when the sampler stops early", async () => {
    const exitCode = await runWithSamples({
      command: exitsAfterMarker(3, 1000),
      sampler: node(
        `console.error("access denied"); ${mark()} process.exit(1)`,
      ),
      print,
    });

    expect(exitCode).toBe(3);
    expect(printed.join("\n")).toMatch(
      /Samples are missing: the sampler stopped after \d+\.\d s: access denied/,
    );
  });

  it("says that samples are missing when the sampler prints nothing", async () => {
    await runWithSamples({
      command: exitsAfterMarker(3),
      sampler: node(`${mark()} setInterval(() => {}, 1000)`),
      print,
    });

    expect(printed.join("\n")).toContain(
      "Samples are missing: the sampler gave fewer than two readings",
    );
  });

  it("says that samples are missing when a reading holds no figures", async () => {
    const exitCode = await runWithSamples({
      command: exitsAfterMarker(3),
      sampler: node(`console.log("{}"); ${mark()} setInterval(() => {}, 1000)`),
      print,
    });

    expect(exitCode).toBe(3);
    expect(printed.join("\n")).toContain("Samples are missing");
  });

  it.each([0, 3])(
    "leaves no sampler behind after exit code %i",
    async (code) => {
      await runWithSamples({
        command: exitsAfterMarker(code),
        sampler: node(`${mark()} setInterval(() => {}, 1000)`),
        print,
      });

      const pid = Number(await readFile(marker, "utf8"));
      expect(pid).toBeGreaterThan(0);
      expect(() => process.kill(pid, 0)).toThrow();
    },
  );

  it("passes the command's output and exit code on from the command line", () => {
    const { status, stdout } = spawnSync(
      process.execPath,
      [
        "scripts/with-machine-samples.mjs",
        process.execPath,
        "-e",
        "console.log('from the tests'); process.exit(4)",
      ],
      { encoding: "utf8", cwd: join(import.meta.dirname, "../..") },
    );

    expect(status).toBe(4);
    expect(stdout).toContain("from the tests");
    expect(stdout).toContain("Samples are missing");
  });
});

it.runIf(process.platform === "win32")(
  "reads the processor, memory, disks and processes of a Windows machine",
  { timeout: 60_000 },
  async () => {
    const { file, args } = windowsSampler();
    const sampler = spawn(file, args, { windowsHide: true });
    const row = await new Promise<string>((done, fail) => {
      let output = "";
      let complaint = "";
      sampler.stdout.on("data", (chunk) => {
        output += chunk;
        if (output.includes("\n")) done(output.split("\n")[0] ?? "");
      });
      sampler.stderr.on("data", (chunk) => {
        complaint += chunk;
      });
      sampler.on("error", fail);
      sampler.on("close", () => fail(new Error(complaint)));
    }).finally(() => sampler.kill());

    expect(JSON.parse(row)).toEqual({
      at: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
      cores: expect.any(Number),
      freeBytes: expect.any(Number),
      cpu: { idle: expect.any(Number), clock: expect.any(Number) },
      disks: expect.arrayContaining([
        {
          name: expect.stringContaining("C:"),
          idle: expect.any(Number),
          bytes: expect.any(Number),
          queue: expect.any(Number),
          clock: expect.any(Number),
        },
      ]),
      processes: expect.arrayContaining([
        expect.stringMatching(/^\d+ \d+ powershell\.exe$/),
      ]),
    });
  },
);
