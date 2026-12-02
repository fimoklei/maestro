import { describe, expect, it } from "vitest";
import { classifyDeployedDrift } from "./deployed-content-drift";

describe("classifyDeployedDrift", () => {
  it("is clean when every live file matches its lock hash exactly", () => {
    const hashes = { "SKILL.md": "sha256:aaa", "tests.md": "sha256:bbb" };
    expect(classifyDeployedDrift(hashes, { ...hashes })).toBe("clean");
  });

  it("diverges when a deployed file's content was edited (hash differs)", () => {
    const lock = { "SKILL.md": "sha256:aaa" };
    const live = { "SKILL.md": "sha256:edited" };
    expect(classifyDeployedDrift(lock, live)).toBe("diverged");
  });

  it("diverges when a lock-recorded file is missing from the deployed copy", () => {
    const lock = { "SKILL.md": "sha256:aaa", "tests.md": "sha256:bbb" };
    const live = { "SKILL.md": "sha256:aaa" };
    expect(classifyDeployedDrift(lock, live)).toBe("diverged");
  });

  it("diverges on an untracked file the lockfile does not record", () => {
    const lock = { "SKILL.md": "sha256:aaa" };
    const live = { "SKILL.md": "sha256:aaa", "STRAY.md": "sha256:ccc" };
    expect(classifyDeployedDrift(lock, live)).toBe("diverged");
  });

  it("is clean when only the release holds Python bytecode apm never deploys", () => {
    const released = {
      "SKILL.md": "sha256:aaa",
      "scripts/__pycache__/tool.cpython-314.pyc": "sha256:pyc",
      "scripts/loose.pyo": "sha256:pyo",
    };
    const live = { "SKILL.md": "sha256:aaa" };
    expect(classifyDeployedDrift(released, live)).toBe("clean");
  });

  it("is clean when running a deployed script wrote a __pycache__ folder", () => {
    const lock = { "SKILL.md": "sha256:aaa" };
    const live = {
      "SKILL.md": "sha256:aaa",
      "scripts/__pycache__/tool.cpython-314.pyc": "sha256:pyc",
      "scripts/__pycache__/notes.txt": "sha256:txt",
    };
    expect(classifyDeployedDrift(lock, live)).toBe("clean");
  });
});
