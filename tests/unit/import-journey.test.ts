import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { InventoryGitPort } from "../../packages/core/src/deploy/deploy-skill";
import { InMemoryCopyTree } from "../../packages/core/src/filesystem/copy-tree-fs.fake";
import { InMemoryHarnessGit } from "../../packages/core/src/harness/harness-git.fake";
import { inMemoryApp, unreachable } from "../helpers/in-memory-app";

const manifest = (name: string, body = "Body.") =>
  `---\nname: ${name}\ndescription: Reviews code.\n---\n\n${body}\n`;

const RELEASED = manifest("tdd");
const EDITED = manifest("tdd", "Edited.");

const HOMES = [
  {
    system: "a macOS-style home",
    platform: "darwin",
    accountHome: "/Users/me",
    env: { HOME: "/Users/me/work", MAESTRO_HOME: "/Users/me/work/.maestro" },
    home: "/Users/me/work",
    typed: (path: string) => path,
    movedClaude: "/Users/me/moved/claude",
    elsewhere: "/Volumes/other/skills",
    sibling: "/Users/me/work-old/skills",
  },
  {
    system: "a Windows-style home",
    platform: "win32",
    accountHome: "C:\\Users\\me",
    env: {
      HOME: "C:\\Users\\me\\work",
      MAESTRO_HOME: "C:\\Users\\me\\work\\.maestro",
    },
    home: "C:/Users/me/work",
    typed: (path: string) => path.replaceAll("/", "\\"),
    movedClaude: "C:/Users/me/moved/claude",
    elsewhere: "D:/other/skills",
    sibling: "C:/Users/me/work-old/skills",
  },
] as const;

describe.each(HOMES)("importing with $system", (at) => {
  const { home, movedClaude, typed } = at;
  const harness = `${home}/harness`;
  const downloads = `${home}/downloads`;

  const world = (
    options: { readsAccountHome?: boolean; homeTyped?: string } = {},
  ) => {
    const disk = new InMemoryCopyTree();
    const git = new InMemoryHarnessGit().settled({ tdd: RELEASED }, "release");
    git.root = harness;
    git.tags = [{ name: "v1.0.0", commit: "release" }];
    disk.write(`${harness}/.apm/skills/tdd/SKILL.md`, RELEASED);
    disk.write(`${harness}/.maestro/prompts/held.md`, "Held.\n");
    const app = inMemoryApp({
      platform: at.platform,
      env: {
        ...at.env,
        HOME: options.homeTyped ?? at.env.HOME,
        MAESTRO_INVENTORY_PATH: typed(harness),
        ...(options.readsAccountHome === true
          ? { CLAUDE_CONFIG_DIR: typed(movedClaude) }
          : {}),
      },
      home: () =>
        options.readsAccountHome === true
          ? at.accountHome
          : (options.homeTyped ?? at.env.HOME),
      fs: disk.fileSystem(),
      copyTree: disk,
      toolPresence: { detectGlobalTools: async () => ["claude", "codex"] },
      git: {
        harness: git,
        inventory: () =>
          unreachable<InventoryGitPort>("inventoryGit", {
            readSkillFilesAtTag: async () => null,
          }),
      },
    });
    const post = async (path: string, body: object) => {
      const response = await app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return response.json();
    };
    const inHarness = (path: string) =>
      disk.read(`${harness}/${path}`)?.toString("utf8");
    return { disk, post, inHarness };
  };

  const record = (repoUrl: string, claudeRoot: string) => {
    const hash = createHash("sha256").update(RELEASED).digest("hex");
    const files = [
      `${claudeRoot}/skills/tdd/SKILL.md`,
      ".agents/skills/tdd/SKILL.md",
    ];
    return [
      "dependencies:",
      "- virtual_path: .apm/skills/tdd",
      "  resolved_ref: v1.0.0",
      "  package_type: claude_skill",
      "  host: github.com",
      `  repo_url: ${repoUrl}`,
      "  deployed_files:",
      ...files.flatMap((file) => [
        `  - ${file.replace("/SKILL.md", "")}`,
        `  - ${file}`,
      ]),
      "  deployed_file_hashes:",
      ...files.map((file) => `    ${file}: sha256:${hash}`),
      "",
    ].join("\n");
  };

  const movedToolFolder = (repoUrl: string, codex = EDITED) => {
    const w = world({ readsAccountHome: true });
    w.disk.write(`${home}/.apm/apm.lock.yaml`, record(repoUrl, movedClaude));
    w.disk.write(`${movedClaude}/skills/tdd/SKILL.md`, EDITED);
    w.disk.write(`${home}/.agents/skills/tdd/SKILL.md`, codex);
    return w;
  };

  const pick = (entry: string) => ({
    entry,
    replace: false,
    replaceOwnChange: false,
  });

  it("imports one skill folder with everything below it", async () => {
    const { disk, post, inHarness } = world();
    disk.write(`${downloads}/Code Review/SKILL.md`, manifest("anything"));
    disk.write(`${downloads}/Code Review/steps/one.md`, "One.\n");
    disk.write(`${downloads}/Code Review/.git/config`, "[core]\n");
    disk.symlink(
      `${downloads}/Code Review/linked`,
      `${downloads}/Code Review/steps`,
    );
    disk.symlink(
      `${downloads}/Code Review/history`,
      `${downloads}/Code Review/.git`,
    );
    const source = typed(`${downloads}/Code Review`);

    expect(
      await post("/api/harness/import/skills/check", { source }),
    ).toMatchObject({
      folderBlocker: null,
      folder: downloads,
      folders: [{ entry: "Code Review", name: "code-review", refusal: null }],
    });
    expect(
      await post("/api/harness/import/skills", {
        source: typed(downloads),
        entries: [pick("Code Review")],
      }),
    ).toMatchObject({ outcomes: [{ name: "code-review", refusal: null }] });

    expect(inHarness(".apm/skills/code-review/SKILL.md")).toBe(
      manifest("code-review"),
    );
    expect(inHarness(".apm/skills/code-review/steps/one.md")).toBe("One.\n");
    expect(inHarness(".apm/skills/code-review/linked/one.md")).toBe("One.\n");
    expect(
      disk.filePaths().filter((path) => path.startsWith(`${harness}/.apm/`)),
    ).toHaveLength(4);
  });

  it("imports several skills from one folder", async () => {
    const { disk, post, inHarness } = world();
    for (const name of ["notes", "review"]) {
      disk.write(`${downloads}/${name}/SKILL.md`, manifest(name));
    }

    expect(
      await post("/api/harness/import/skills", {
        source: typed(downloads),
        entries: [pick("notes"), pick("review")],
      }),
    ).toMatchObject({
      outcomes: [
        { name: "notes", refusal: null },
        { name: "review", refusal: null },
      ],
    });

    expect(inHarness(".apm/skills/notes/SKILL.md")).toBe(manifest("notes"));
    expect(inHarness(".apm/skills/review/SKILL.md")).toBe(manifest("review"));
  });

  it("refuses a skill with a link that leaves its folder", async () => {
    const { disk, post } = world();
    disk.write(`${downloads}/review/SKILL.md`, manifest("review"));
    disk.write(`${downloads}/review-private/key.md`, "Private.\n");
    disk.symlink(
      `${downloads}/review/key.md`,
      `${downloads}/review-private/key.md`,
    );

    expect(
      await post("/api/harness/import/skills", {
        source: typed(downloads),
        entries: [pick("review")],
      }),
    ).toMatchObject({ outcomes: [{ refusal: "unsafe-link" }] });
  });

  it("imports a prompt and reads it back", async () => {
    const { post, inHarness } = world();

    expect(
      await post("/api/harness/prompts/import", {
        prompts: [
          {
            name: "review-pr",
            frontmatter: "",
            description: "Review a pull request.",
            text: "Review it.\n",
            example: "",
            replace: false,
          },
        ],
      }),
    ).toEqual({
      outcomes: [{ name: "review-pr", imported: true, mode: "add" }],
    });

    expect(inHarness(".maestro/prompts/review-pr.md")).toContain("Review it.");
    expect(
      await post("/api/harness/prompt/read", { name: "review-pr" }),
    ).toMatchObject({ description: "Review a pull request." });
  });

  it.each([
    ["outside the home folder", at.elsewhere],
    ["whose name only starts like the home folder", at.sibling],
  ])("refuses a folder %s", async (_, folder) => {
    const { disk, post } = world();
    disk.write(`${folder}/review/SKILL.md`, manifest("review"));

    expect(
      await post("/api/harness/import/skills/check", {
        source: typed(folder),
      }),
    ).toEqual({ folderBlocker: "outside-root", folder: null, folders: [] });
  });

  it("recognises another Harness's skill in a moved tool folder", async () => {
    const { post } = movedToolFolder("someone-else/harness");

    expect(
      await post("/api/harness/import/skills/check", {
        source: typed(`${movedClaude}/skills`),
      }),
    ).toMatchObject({ folders: [{ entry: "tdd", refusal: "deployed-copy" }] });
  });

  it("imports local edits from a moved tool folder", async () => {
    const { post, inHarness } = movedToolFolder("acme/harness");
    const target = { kind: "global" };

    expect(
      await post("/api/deploy/import-local-edits/check", { target }),
    ).toEqual({ skills: [{ name: "tdd", refusal: null }] });
    expect(
      await post("/api/deploy/import-local-edits", {
        target,
        names: ["tdd"],
        undo: [],
        replace: [],
        selected: [],
      }),
    ).toEqual({ outcomes: [{ name: "tdd", refusal: null }] });

    expect(inHarness(".apm/skills/tdd/SKILL.md")).toBe(EDITED);
  });

  if (at.platform === "win32")
    it("treats another letter case of the home folder as the home folder", async () => {
      const homeTyped = "c:\\USERS\\ME\\WORK";
      const { disk, post } = world({ homeTyped });
      const project = `${home}/project`;
      disk.symlink("C:/USERS/ME/WORK", home);
      disk.symlink("C:/USERS/ME/WORK/DOWNLOADS", downloads);
      disk.write(`${downloads}/review/SKILL.md`, manifest("review"));
      disk.write(`${project}/.git`, "gitdir: elsewhere");
      disk.write(`${project}/apm.lock.yaml`, record("acme/harness", ".claude"));
      disk.write(`${project}/.claude/skills/tdd/SKILL.md`, EDITED);
      disk.write(
        `${project}/.agents/skills/tdd/SKILL.md`,
        manifest("tdd", "Other."),
      );

      expect(
        await post("/api/harness/import/skills/check", {
          source: `${homeTyped}\\DOWNLOADS`,
        }),
      ).toMatchObject({
        folderBlocker: null,
        folders: [{ entry: "review", refusal: null }],
      });

      await post("/api/registry/repos", { path: project });
      expect(
        await post("/api/deploy/import-local-edits/check", {
          target: { kind: "repo", repoPath: project },
        }),
      ).toMatchObject({
        skills: [
          {
            folders: [
              "~/project/.claude/skills/tdd",
              "~/project/.agents/skills/tdd",
            ],
          },
        ],
      });
    });

  it("names each differing copy by its folder, from home where it is inside", async () => {
    const { post } = movedToolFolder("acme/harness", manifest("tdd", "Other."));

    expect(
      await post("/api/deploy/import-local-edits/check", {
        target: { kind: "global" },
      }),
    ).toMatchObject({
      skills: [
        { folders: [`${movedClaude}/skills/tdd`, "~/.agents/skills/tdd"] },
      ],
    });
  });
});
