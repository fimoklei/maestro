import {
  mkdir,
  mkdtemp,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nodeApp } from "../helpers/node-app";
import { realForm } from "../helpers/real-form";

describe("harness import of several skills over HTTP", () => {
  let base: string;
  let harnessRoot: string;
  let repo: string;
  let folder: string;

  const manifest = (description = "Reviews code.") =>
    `---\nname: anything\ndescription: ${description}\n---\n\nBody.\n`;

  const skill = async (name: string, description?: string) => {
    await mkdir(join(folder, name), { recursive: true });
    await writeFile(join(folder, name, "SKILL.md"), manifest(description));
  };

  const makeApp = () =>
    nodeApp({
      HOME: base,
      MAESTRO_HOME: base,
      MAESTRO_INVENTORY_PATH: harnessRoot,
    });

  const post = (app: ReturnType<typeof makeApp>, path: string, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  // A registered repo whose apm.lock.yaml records `foreign` as deployed by a
  // Harness that is not the connected one.
  const registerWithForeignDeploy = async (app: ReturnType<typeof makeApp>) => {
    await mkdir(join(repo, ".git"), { recursive: true });
    await writeFile(
      join(repo, "apm.lock.yaml"),
      [
        "dependencies:",
        "- virtual_path: skills/foreign",
        "  resolved_ref: v1.0.0",
        "  package_type: claude_skill",
        "  host: github.com",
        "  repo_url: someone-else/their-harness",
        "  deployed_files:",
        "  - .claude/skills/foreign",
        "  - .claude/skills/foreign/SKILL.md",
        "",
      ].join("\n"),
    );
    const response = await post(app, "/api/registry/repos", { path: repo });
    expect(response.status).toBe(201);
  };

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-import-skills-"));
    harnessRoot = join(base, "harness");
    repo = join(base, "repo");
    folder = join(repo, ".claude", "skills");
    await mkdir(join(harnessRoot, ".apm", "skills", "review"), {
      recursive: true,
    });
    await skill("code-review");
    await skill("tdd");
    await skill("notes-helper", "");
    await skill("foreign");
    await skill("review");
    await mkdir(join(folder, ".git"), { recursive: true });
  });

  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it("lists each skill folder inside the chosen one with its verdict", async () => {
    const app = makeApp();
    await registerWithForeignDeploy(app);

    const response = await post(app, "/api/harness/import/skills/check", {
      source: folder,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      folderBlocker: null,
      folder: await realForm(folder),
      folders: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
          category: null,
          ownChange: false,
        },
        {
          entry: "foreign",
          name: "foreign",
          refusal: "deployed-copy",
          replaces: false,
          category: null,
          ownChange: false,
        },
        {
          entry: "notes-helper",
          name: "notes-helper",
          refusal: "empty-description",
          replaces: false,
          category: null,
          ownChange: false,
        },
        // This Harness is no git clone, so a replace cannot prove it loses no work.
        {
          entry: "review",
          name: "review",
          refusal: null,
          replaces: true,
          category: null,
          ownChange: true,
        },
        {
          entry: "tdd",
          name: "tdd",
          refusal: null,
          replaces: false,
          category: null,
          ownChange: false,
        },
      ],
    });
  });

  it("reads each folder's category from its SKILL.md, null where it names none or an invalid one", async () => {
    const app = makeApp();
    const categorised = (category: string) =>
      `---\nname: anything\ndescription: Reviews code.\nmetadata:\n  category: ${category}\n---\n\nBody.\n`;
    await writeFile(
      join(folder, "code-review", "SKILL.md"),
      categorised("Quality"),
    );
    await writeFile(join(folder, "tdd", "SKILL.md"), categorised('"   "'));

    const response = await post(app, "/api/harness/import/skills/check", {
      source: folder,
    });

    const { folders } = (await response.json()) as {
      folders: { entry: string; category: string | null }[];
    };
    expect(folders.map(({ entry, category }) => ({ entry, category }))).toEqual(
      [
        { entry: "code-review", category: "Quality" },
        { entry: "foreign", category: null },
        { entry: "notes-helper", category: null },
        { entry: "review", category: null },
        { entry: "tdd", category: null },
      ],
    );
  });

  it("refuses a chosen folder outside the home folder and lists nothing", async () => {
    const app = makeApp();

    const response = await post(app, "/api/harness/import/skills/check", {
      source: tmpdir(),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      folderBlocker: "outside-root",
      folder: null,
      folders: [],
    });
  });

  it.runIf(process.platform === "win32")(
    "opens a folder in the home folder typed in another letter case on Windows",
    async () => {
      const app = nodeApp({
        HOME: base.toUpperCase(),
        MAESTRO_HOME: base,
        MAESTRO_INVENTORY_PATH: harnessRoot,
      });

      for (const source of [folder.toUpperCase(), folder.toLowerCase()]) {
        const response = await post(app, "/api/harness/import/skills/check", {
          source,
        });
        expect(await response.json()).toMatchObject({
          folderBlocker: null,
          folder: await realForm(folder),
        });
      }
    },
  );

  it("copies only the ticked folders, and refuses the ones that cannot land", async () => {
    const app = makeApp();
    await registerWithForeignDeploy(app);

    const response = await post(app, "/api/harness/import/skills", {
      source: folder,
      entries: [
        { entry: "code-review", replace: false, replaceOwnChange: false },
        { entry: "foreign", replace: false, replaceOwnChange: false },
        { entry: "review", replace: false, replaceOwnChange: false },
      ],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      outcomes: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
        },
        {
          entry: "foreign",
          name: "foreign",
          refusal: "deployed-copy",
          replaces: false,
        },
        {
          entry: "review",
          name: "review",
          refusal: "name-taken",
          replaces: false,
        },
      ],
    });
    expect((await readdir(join(harnessRoot, ".apm", "skills"))).sort()).toEqual(
      ["code-review", "review"],
    );
  });

  it("refuses a folder that turned bad after the scan and still lands the rest", async () => {
    const app = makeApp();
    const scan = await post(app, "/api/harness/import/skills/check", {
      source: folder,
    });
    expect(await scan.json()).toMatchObject({
      folders: expect.arrayContaining([
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
          category: null,
          ownChange: false,
        },
      ]),
    });
    await rm(join(folder, "code-review", "SKILL.md"));

    const response = await post(app, "/api/harness/import/skills", {
      source: folder,
      entries: [
        { entry: "code-review", replace: false, replaceOwnChange: false },
        { entry: "tdd", replace: false, replaceOwnChange: false },
      ],
    });

    expect(await response.json()).toEqual({
      outcomes: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: "missing-manifest",
          replaces: false,
        },
        { entry: "tdd", name: "tdd", refusal: null, replaces: false },
      ],
    });
    expect((await readdir(join(harnessRoot, ".apm", "skills"))).sort()).toEqual(
      ["review", "tdd"],
    );
  });

  it("refuses an entry that is not a folder directly inside the chosen one", async () => {
    const app = makeApp();

    const response = await post(app, "/api/harness/import/skills", {
      source: folder,
      entries: [
        { entry: "../code-review", replace: false, replaceOwnChange: false },
      ],
    });

    expect(response.status).toBe(400);
    expect(await readdir(join(harnessRoot, ".apm", "skills"))).toEqual([
      "review",
    ]);
  });

  it("lists a chosen folder with its own SKILL.md as the only row, relative to the folder around it", async () => {
    const app = makeApp();
    const chosen = join(folder, "code-review");
    await mkdir(join(chosen, "references", "nested"), { recursive: true });
    await writeFile(
      join(chosen, "references", "nested", "SKILL.md"),
      manifest(),
    );

    const response = await post(app, "/api/harness/import/skills/check", {
      source: chosen,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      folderBlocker: null,
      folder: await realForm(folder),
      folders: [
        {
          entry: "code-review",
          name: "code-review",
          refusal: null,
          replaces: false,
          category: null,
          ownChange: false,
        },
      ],
    });
  });

  it("imports the one skill a chosen skill folder lists", async () => {
    const app = makeApp();
    const scan = await post(app, "/api/harness/import/skills/check", {
      source: join(folder, "tdd"),
    });
    const { folder: relativeTo } = (await scan.json()) as { folder: string };

    const response = await post(app, "/api/harness/import/skills", {
      source: relativeTo,
      entries: [{ entry: "tdd", replace: false, replaceOwnChange: false }],
    });

    expect(await response.json()).toEqual({
      outcomes: [{ entry: "tdd", name: "tdd", refusal: null, replaces: false }],
    });
    expect((await readdir(join(harnessRoot, ".apm", "skills"))).sort()).toEqual(
      ["review", "tdd"],
    );
  });

  // Scans the chosen folder, then imports every row the scan listed.
  const scanThenImport = async (chosen: string) => {
    const app = makeApp();
    const scan = await post(app, "/api/harness/import/skills/check", {
      source: chosen,
    });
    const listed = (await scan.json()) as {
      folder: string;
      folders: { entry: string }[];
    };
    const response = await post(app, "/api/harness/import/skills", {
      source: listed.folder,
      entries: listed.folders.map(({ entry }) => ({
        entry,
        replace: false,
        replaceOwnChange: false,
      })),
    });
    return response.json();
  };

  it("imports a chosen skill folder whose name starts with a dot", async () => {
    await skill(".hidden-helper");

    expect(await scanThenImport(join(folder, ".hidden-helper"))).toEqual({
      outcomes: [
        {
          entry: ".hidden-helper",
          name: "hidden-helper",
          refusal: null,
          replaces: false,
        },
      ],
    });
    expect((await readdir(join(harnessRoot, ".apm", "skills"))).sort()).toEqual(
      ["hidden-helper", "review"],
    );
  });

  it("names a chosen skill folder that is a link after the link, not its target", async () => {
    const target = join(base, "elsewhere", "target-name");
    await mkdir(target, { recursive: true });
    await writeFile(join(target, "SKILL.md"), manifest());
    await symlink(target, join(folder, "linked-skill"));

    expect(await scanThenImport(join(folder, "linked-skill"))).toEqual({
      outcomes: [
        {
          entry: "linked-skill",
          name: "linked-skill",
          refusal: null,
          replaces: false,
        },
      ],
    });
    expect((await readdir(join(harnessRoot, ".apm", "skills"))).sort()).toEqual(
      ["linked-skill", "review"],
    );
  });

  it("refuses an entry the chosen folder does not list", async () => {
    const app = makeApp();

    const response = await post(app, "/api/harness/import/skills", {
      source: folder,
      entries: [{ entry: "missing", replace: false, replaceOwnChange: false }],
    });

    expect(await response.json()).toEqual({
      outcomes: [
        {
          entry: "missing",
          name: "missing",
          refusal: "not-found",
          replaces: false,
        },
      ],
    });
  });
});
