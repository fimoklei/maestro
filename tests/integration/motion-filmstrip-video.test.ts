import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

const filmstrip = resolve(
  import.meta.dirname,
  "../../scripts/motion-filmstrip.mjs",
);

it("names ffmpeg before it opens a browser when --video cannot record", () => {
  const empty = mkdtempSync(join(tmpdir(), "no-ffmpeg-"));
  try {
    const args = ["--url", "http://localhost:1", "--steps", "[]", "--out"];
    const { status, stderr } = spawnSync(
      process.execPath,
      [filmstrip, ...args, empty, "--video"],
      { encoding: "utf8", env: { ...process.env, PATH: empty, Path: empty } },
    );

    expect(status).toBe(1);
    expect(stderr).toMatch(/^\[motion:filmstrip\] --video needs ffmpeg/);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});
