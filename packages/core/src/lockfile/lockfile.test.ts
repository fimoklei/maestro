import { describe, expect, it } from "vitest";
import {
  classifyPackageType,
  claudeSkillName,
  parseLockfile,
  unreadableCovers,
} from "./lockfile";

function skillEntry(opts?: { hashes?: boolean }): string {
  const hashes = opts?.hashes
    ? [
        "    deployed_file_hashes:",
        "      .claude/skills/tdd/SKILL.md: sha256:abc",
      ]
    : [];
  return [
    "dependencies:",
    "  - resolved_ref: v0.5.0",
    "    virtual_path: .apm/skills/tdd",
    "    package_type: claude_skill",
    ...hashes,
    "",
  ].join("\n");
}

describe("parseLockfile", () => {
  it("returns the dependencies of a valid lockfile", () => {
    const result = parseLockfile(skillEntry(), "linux");

    expect(result).toEqual({
      ok: true,
      deployments: [],
      entries: [
        {
          resolved_ref: "v0.5.0",
          virtual_path: ".apm/skills/tdd",
          package_type: "claude_skill",
        },
      ],
      unreadable: [],
    });
  });

  it("carries the optional per-file hashes when present", () => {
    const result = parseLockfile(skillEntry({ hashes: true }), "linux");

    expect(result).toEqual({
      ok: true,
      deployments: [],
      entries: [
        {
          resolved_ref: "v0.5.0",
          virtual_path: ".apm/skills/tdd",
          package_type: "claude_skill",
          deployed_file_hashes: { ".claude/skills/tdd/SKILL.md": "sha256:abc" },
        },
      ],
      unreadable: [],
    });
  });

  const windowsPaths = [
    "dependencies:",
    "- resolved_ref: v0.5.0",
    "  virtual_path: .apm\\skills\\tdd",
    "  package_type: claude_skill",
    "  deployed_files:",
    "  - d:\\work\\claude\\skills\\tdd\\SKILL.md",
    "  - .agents/skills/tdd/SKILL.md",
    "  deployed_file_hashes:",
    "    d:\\work\\claude\\skills\\tdd\\SKILL.md: sha256:abc",
    "- virtual_path: .apm\\skills\\local-one",
    "deployments:",
    "- target: claude",
    "  value: .claude-work\\skills\\tdd",
    "",
  ].join("\n");

  it("gives every recorded path one form on Windows", () => {
    expect(parseLockfile(windowsPaths, "win32")).toEqual({
      ok: true,
      entries: [
        {
          resolved_ref: "v0.5.0",
          virtual_path: ".apm/skills/tdd",
          package_type: "claude_skill",
          deployed_files: [
            "D:/work/claude/skills/tdd/SKILL.md",
            ".agents/skills/tdd/SKILL.md",
          ],
          deployed_file_hashes: {
            "D:/work/claude/skills/tdd/SKILL.md": "sha256:abc",
          },
        },
      ],
      unreadable: [{ virtualPath: ".apm/skills/local-one" }],
      deployments: [{ target: "claude", value: ".claude-work/skills/tdd" }],
    });
  });

  it("keeps a backslash in a file name on macOS", () => {
    expect(parseLockfile(windowsPaths, "darwin")).toMatchObject({
      deployments: [{ value: ".claude-work\\skills\\tdd" }],
    });
  });

  it("fails on text that is not valid YAML", () => {
    expect(parseLockfile("dependencies: [unterminated\n", "linux")).toEqual({
      ok: false,
    });
  });

  it("fails when the shape does not match the schema", () => {
    expect(parseLockfile("dependencies: not-a-list\n", "linux")).toEqual({
      ok: false,
    });
  });

  it("keeps the readable entries when one entry is missing resolved_ref", () => {
    const raw = [
      "dependencies:",
      "  - virtual_path: .apm/skills/local-one",
      "    package_type: claude_skill",
      "  - resolved_ref: v0.5.0",
      "    virtual_path: .apm/skills/tdd",
      "    package_type: claude_skill",
      "",
    ].join("\n");

    expect(parseLockfile(raw, "linux")).toEqual({
      ok: true,
      deployments: [],
      entries: [
        {
          resolved_ref: "v0.5.0",
          virtual_path: ".apm/skills/tdd",
          package_type: "claude_skill",
        },
      ],
      unreadable: [{ virtualPath: ".apm/skills/local-one" }],
    });
  });

  it("reports an unreadable entry that has no usable virtual_path", () => {
    const raw = ["dependencies:", "  - not-an-object", ""].join("\n");

    expect(parseLockfile(raw, "linux")).toEqual({
      ok: true,
      deployments: [],
      entries: [],
      unreadable: [{ virtualPath: null }],
    });
  });

  it("reads a skill entry without a virtual_path as unreadable, never as a nameless skill", () => {
    const raw = [
      "dependencies:",
      "- resolved_ref: v0.5.0",
      "  package_type: claude_skill",
      "",
    ].join("\n");

    expect(parseLockfile(raw, "linux")).toEqual({
      ok: true,
      deployments: [],
      entries: [],
      unreadable: [{ virtualPath: null }],
    });
  });
});

describe("unreadableCovers", () => {
  it("covers a skill an unreadable entry names", () => {
    expect(unreadableCovers([{ virtualPath: ".apm/skills/tdd" }], "tdd")).toBe(
      true,
    );
  });

  it("covers every skill when an unreadable entry cannot be named", () => {
    expect(unreadableCovers([{ virtualPath: null }], "tdd")).toBe(true);
  });

  it("leaves a skill no unreadable entry names alone", () => {
    expect(
      unreadableCovers([{ virtualPath: ".apm/skills/other" }], "tdd"),
    ).toBe(false);
  });
});

describe("claudeSkillName", () => {
  it("names a claude_skill entry by its virtual_path basename", () => {
    expect(
      claudeSkillName({
        resolved_ref: "v0.5.0",
        virtual_path: ".apm/skills/tdd",
        package_type: "claude_skill",
      }),
    ).toBe("tdd");
  });

  it("returns null for any other package_type", () => {
    expect(
      claudeSkillName({
        resolved_ref: "v0.5.0",
        virtual_path: "hooks/format",
        package_type: "claude_hook",
      }),
    ).toBeNull();
  });
});

describe("classifyPackageType", () => {
  it("classifies a claude_skill as a skill", () => {
    expect(classifyPackageType("claude_skill")).toBe("skill");
  });

  it("classifies a materialized hybrid as unsupported, not as another primitive", () => {
    expect(classifyPackageType("hybrid")).toBe("unsupported");
  });

  it("classifies a marketplace_plugin as unsupported", () => {
    expect(classifyPackageType("marketplace_plugin")).toBe("unsupported");
  });

  it("classifies apm's own invalid verdict as invalid", () => {
    expect(classifyPackageType("invalid")).toBe("invalid");
  });

  it("classifies a genuinely different primitive as other", () => {
    expect(classifyPackageType("claude_hook")).toBe("other");
  });
});

describe("parseLockfile package_type shape", () => {
  it("refuses an entry whose package_type is not a bounded token", () => {
    const raw = [
      "dependencies:",
      "- resolved_ref: v0.5.0",
      "  virtual_path: skills/tdd",
      '  package_type: "<script>alert(1)</script>"',
      "",
    ].join("\n");

    const parsed = parseLockfile(raw, "linux");

    expect(parsed).toEqual({
      ok: true,
      deployments: [],
      entries: [],
      unreadable: [{ virtualPath: "skills/tdd" }],
    });
  });
});

describe("parseLockfile deployments", () => {
  it("reads each deployment row's deploy root and path, and drops a malformed row", () => {
    const raw = [
      "dependencies: []",
      "deployments:",
      "- kind: project-relative",
      "  target: claude",
      "  value: .claude-work/skills/tdd/SKILL.md",
      "  scope: user",
      "- target: 7",
      "  value: .claude/skills/tdd/SKILL.md",
    ].join("\n");

    const parsed = parseLockfile(raw, "linux");

    expect(parsed.ok && parsed.deployments).toEqual([
      { target: "claude", value: ".claude-work/skills/tdd/SKILL.md" },
    ]);
  });
});
