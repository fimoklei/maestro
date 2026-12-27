import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { whileUnwritable } from "../../scripts/smoke-unwritable.mjs";

it("keeps the folder as it is for an apm that replaces a file or adds a folder", async () => {
  const root = mkdtempSync(join(tmpdir(), "smoke-unwritable-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const skill = join(root, "code-review");
  mkdirSync(skill);
  writeFileSync(join(skill, "SKILL.md"), "deployed\n");

  await whileUnwritable(skill, () => {
    const deployed = join(skill, "SKILL.md");
    expect(() => {
      const next = join(skill, ".next");
      writeFileSync(next, "newer\n");
      try {
        renameSync(next, deployed);
      } finally {
        rmSync(next);
      }
    }).toThrow();
    expect(() => unlinkSync(deployed)).toThrow();
    expect(() => mkdirSync(join(skill, "references"))).toThrow();
  });

  expect(readdirSync(skill)).toEqual(["SKILL.md"]);
  expect(readFileSync(join(skill, "SKILL.md"), "utf8")).toBe("deployed\n");
  rmSync(join(skill, "SKILL.md"));
  writeFileSync(join(skill, "new.md"), "");
  expect(readdirSync(skill)).toEqual(["new.md"]);
});
