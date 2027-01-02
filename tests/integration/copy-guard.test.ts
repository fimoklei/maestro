import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findOffenders } from "../../scripts/copy-guard.mjs";
import { makeSourceTree, plantIn } from "../helpers/source-tree";

const guard = resolve(import.meta.dirname, "../../scripts/copy-guard.mjs");

let root: string;

beforeEach(() => {
  root = makeSourceTree("copy-guard");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const plant = (path: string, content: string) => plantIn(root, path, content);

describe("copy guard", () => {
  it("passes copy that uses the current screen words", () => {
    plant(
      "packages/web/src/a-copy.ts",
      [
        'export const a = "Set the Harness location, then select Re-read Skills.";',
        'export const b = "Read just now";',
        'export const c = "Is it 1 !== 2?";',
        'export const d = "The Harness already holds a skill under it. Pick another name.";',
        'export const e = "Fix the skill, then deploy again.";',
        'export const f = "Overwrite and deploy tdd";',
        'export const g = "Remove from target";',
        'export const h = "Free up disk space, then deploy again.";',
        'export const i = "Import skills";',
        'export const j = "Import prompts…";',
        'export const k = "Edit prompt";',
        'export const l = "Not read yet";',
        'export const m = "Read failed";',
        'export const o = "Couldn\'t read your clone";',
        "",
      ].join("\n"),
    );

    expect(findOffenders(root)).toEqual([]);
  });

  it.each([
    ["the Inventory source screen", "Inventory source"],
    ["Maestro refreshed Inventory.", "refreshed"],
    ["Select Retry check to read it again.", "Retry check"],
    ["Select Plan release first.", "Plan release"],
    ["The Harness was fetched.", "fetched"],
    ["This skill is Deprecated now.", "Deprecated"],
    ["Deprecated", "Deprecated"],
    ["Select Deploy again to replace it.", "Deploy again"],
    ["Deploy commit-message again", "Deploy commit-message again"],
    ["The skill is up-to-date.", "up-to-date"],
    ["The target shows drift today.", "drift"],
    ["The skill folder is a symlink here.", "symlink"],
    ["Press Close to finish.", "Press Close"],
    ["Then click Deploy skill.", "click"],
    ["Click here to continue.", "Click"],
    ["Tapping the row opens it.", "Tapping"],
    ["The Release head moved.", "Release head"],
    ["Reload the view to see it.", "Reload the view"],
    ["The skill slug is taken.", "slug"],
    ["Holds primitives deployed from it.", "primitives"],
    ["Deploy skills seamlessly to every target.", "seamless"],
    ["Unlock the full Harness.", "Unlock"],
    ["An AI-powered review of each skill.", "AI-powered"],
    ["Oops, the read failed.", "Oops"],
    ["Let's deploy the skill.", "Let's"],
    ["Deployed tdd! Select Close.", "!"],
    ["Deployed tdd!", "!"],
    ["Nothing was copied. Pick the folder again.", "Pick the"],
    ["Make the folder readable, then pick it again.", "pick it"],
    ["None yet", "None yet"],
    ["Nothing released yet", "Nothing released yet"],
    ["Remove skill — checks still running", "checks still running"],
    ["No repositories registered yet.", "repositories registered yet"],
    ["Could not read Inventory", "Could not"],
    ["The server did not answer.", "did not"],
    ["The prompt is not in your clone.", "is not"],
    ["Maestro cannot read the folder.", "cannot"],
    ["Nothing was installed. Select a skill.", "Nothing was installed"],
    ["Target held by another operation", "Target held by another operation"],
    ["Another change is running", "Another change is running"],
    ["Harness already changing", "Harness already changing"],
    ["Select Show in Deploy-state to open it.", "Show in Deploy-state"],
    ["Close this dialog, then select Delete skill again.", "Close this dialog"],
    ["Update targets", "Update targets"],
    ["Select Update targets to move them.", "Update targets"],
    ["Remove from Claude Code and Codex", "Remove from Claude Code"],
    ["Remove from Codex", "Remove from Codex"],
    ["The skill's files are still on disk.", "on disk"],
    ["Select Import skill to add it.", "Import skill"],
    ["Import skill…", "Import skill"],
    ["Select Import prompt to add it.", "Import prompt"],
    ["Update skill", "Update skill"],
    ["Select Update prompt to change it.", "Update prompt"],
    ["Upload", "Upload"],
    ["Clone not read", "not read"],
    ["Deploy-state not read. Select Re-read Deploy-state.", "not read"],
    ["Couldn't load Harness categories", "Couldn't load"],
    ["Uploads your categories to the connected Harness.", "Uploads"],
    ["Select Upload to open a pull request.", "Upload"],
  ])("fails a string saying %j and names the word", (sentence, word) => {
    plant(
      "packages/web/src/b-copy.ts",
      `export const n = 1;\nexport const b = ${JSON.stringify(sentence)};\n`,
    );

    expect(findOffenders(root)).toEqual([
      `packages/web/src/b-copy.ts:2: ${word}`,
    ]);
  });

  describe("control labels", () => {
    beforeEach(() => {
      plant(
        "packages/web/src/ui/control-labels.ts",
        [
          'export const IMPORT = "Import";',
          'export const UPDATE_TARGET = "Update target";',
          'const RESTORE_SKILL = "Restore skill";',
          "export const RESTORE_LABEL = { skill: RESTORE_SKILL };",
          "",
        ].join("\n"),
      );
    });

    it.each([
      [
        "After the release, select Update target on each target.",
        "Update target",
      ],
      ["The skill is back. Select Restore skill to undo.", "Restore skill"],
    ])("fails a sentence naming %j as plain text", (sentence, label) => {
      plant(
        "packages/web/src/k-copy.ts",
        `export const n = 1;\nexport const k = ${JSON.stringify(sentence)};\n`,
      );

      expect(findOffenders(root)).toEqual([
        `packages/web/src/k-copy.ts:2: ${label}`,
      ]);
    });

    it("passes the constant, a one-word label, a label with no sentence and the server", () => {
      plant(
        "packages/web/src/l-copy.ts",
        [
          'import { UPDATE_TARGET } from "./ui/control-labels";',
          // biome-ignore lint/suspicious/noTemplateCurlyInString: planted source text
          "export const a = `After the release, select ${UPDATE_TARGET} on each target.`;",
          'export const b = "Import copies the folder. Nothing else moves.";',
          'export const c = "Update target status";',
          "",
        ].join("\n"),
      );
      plant(
        "packages/server/src/m.ts",
        'export const m = "Nothing was checked. Select Update target again.";\n',
      );

      expect(findOffenders(root)).toEqual([]);
    });
  });

  it("passes the bare singular only as an import dialog's confirm", () => {
    for (const file of [
      "packages/web/src/harness/import-prompts-copy.ts",
      "packages/web/src/deploy-state/import-local-edits-copy.ts",
    ]) {
      plant(
        file,
        'export const c = n === 1 ? "Import prompt" : "Import skill";\n',
      );
    }

    expect(findOffenders(root)).toEqual([]);
  });

  it("fails the bare singular anywhere else, such as a menu item", () => {
    plant(
      "packages/web/src/harness/import-menu.tsx",
      'export const items = ["Import skill", "Import prompt"];\n',
    );

    expect(findOffenders(root)).toEqual([
      "packages/web/src/harness/import-menu.tsx:1: Import prompt",
      "packages/web/src/harness/import-menu.tsx:1: Import skill",
    ]);
  });

  it("reads JSX text, attributes and the text parts of a template", () => {
    plant(
      "packages/web/src/c.tsx",
      [
        "export const C = ({ tag }: { tag: string }) => (",
        `  <p title={\`Tagged \${tag} and refreshed Inventory\`}>`,
        "    Open the folder picker now",
        "  </p>",
        ");",
        "",
      ].join("\n"),
    );

    const report = findOffenders(root).join("\n");

    expect(report).toContain("packages/web/src/c.tsx:2: refreshed");
    expect(report).toContain("packages/web/src/c.tsx:3: picker");
  });

  it("fails a one-word lowercase retired word that reaches a sentence", () => {
    plant(
      "packages/web/src/g.tsx",
      [
        "export const g = (n: number) =>",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: planted source text
        '  `${n} ${n === 1 ? "primitive" : "items"}`;',
        "export const G = ({ n }: { n: number }) => (",
        '  <p>{n === 1 ? "drift" : "items"}</p>',
        ");",
        "",
      ].join("\n"),
    );

    expect(findOffenders(root)).toEqual([
      "packages/web/src/g.tsx:2: primitive",
      "packages/web/src/g.tsx:4: drift",
    ]);
  });

  it("passes a lowercase code compared, keyed or passed inside a sentence", () => {
    plant(
      "packages/web/src/h.tsx",
      [
        "type Row = { state: string; on: (key: string) => string };",
        "export const h = (row: Row) =>",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: planted source text
        '  `${row.state === "drift" ? "Behind" : row.on("fetch")}`;',
        "export const H = ({ row }: { row: Row }) => (",
        "  <p>",
        '    {row.state === "drift" ? "Behind" : ["primitives"].join("")}',
        "  </p>",
        ");",
        "",
      ].join("\n"),
    );

    expect(findOffenders(root)).toEqual([]);
  });

  it("fails a one-word retired word shown as a display value, returned or held in a const", () => {
    plant(
      "packages/web/src/i.ts",
      [
        'export const tab = { label: "primitives" };',
        "export function word(): string {",
        '  return "slugs";',
        "}",
        'export const shown = () => "picker";',
        'export const UNIT = "symlink";',
        "",
      ].join("\n"),
    );

    expect(findOffenders(root)).toEqual([
      "packages/web/src/i.ts:1: primitives",
      "packages/web/src/i.ts:3: slugs",
      "packages/web/src/i.ts:5: picker",
      "packages/web/src/i.ts:6: symlink",
    ]);
  });

  it("passes a code held as a value: a state, a query key, a type, an event or a hyphenated code", () => {
    plant(
      "packages/web/src/j.ts",
      [
        "type Counts = { primitives: number; skills: number };",
        'export type Only = Pick<Counts, "primitives">;',
        'export const row = { state: "drift", queryKey: ["drift"] };',
        'export const on = () => window.addEventListener("refresh", () => {});',
        "export function reading(known: boolean): string {",
        '  return known ? "unknown" : "up-to-date";',
        "}",
        'export const KIND = "drift" as const;',
        "",
      ].join("\n"),
    );

    expect(findOffenders(root)).toEqual([]);
  });

  it("reads server messages as well", () => {
    plant(
      "packages/server/src/d.ts",
      'export const d = { message: "Nothing was fetched. Reload the page." };\n',
    );

    const report = findOffenders(root).join("\n");

    expect(report).toContain("packages/server/src/d.ts:1: fetched");
  });

  it("ignores retired words in comments, identifiers, codes and routes", () => {
    plant(
      "packages/web/src/e.ts",
      [
        "// The drift view refreshed the symlink picker.",
        "/** The files that stay on disk. */",
        "const refreshDrift = (primitive: string) => primitive;",
        'export const route = "/api/harness/refresh";',
        'export const code = "destination-symlinked";',
        'export const status = "up-to-date";',
        'export const call = refreshDrift("fetch");',
        "",
      ].join("\n"),
    );

    expect(findOffenders(root)).toEqual([]);
  });

  it("ignores tests, stories, test helpers, fixtures and other folders", () => {
    const sentence = 'export const f = "Maestro refreshed Inventory.";\n';
    plant(".gitignore", "node_modules/\n");
    for (const path of [
      "packages/web/src/f.test.ts",
      "packages/web/src/f.test.tsx",
      "packages/web/src/f.stories.tsx",
      "packages/web/src/f-test-helpers.tsx",
      "packages/web/src/test-utils.tsx",
      "packages/web/src/f-fixture.tsx",
      "packages/core/src/f.ts",
      "tests/integration/f.test.ts",
      "packages/web/src/node_modules/f/index.ts",
    ]) {
      plant(path, sentence);
    }

    expect(findOffenders(root)).toEqual([]);
  });

  it("checks every copy catalogue's texts for retired words, not its labels", () => {
    plant(
      "packages/web/src/harness/withdraw-copy.copy.md",
      [
        "# harness/withdraw-copy.ts",
        "",
        "## Body · refreshed clone",
        "",
        "Maestro refreshed your clone.",
        "",
        "## Notice",
        "",
        "- Heading: Couldn't withdraw",
        "- Body: Nothing was fetched.",
        "",
      ].join("\n"),
    );
    plant(
      "packages/web/src/harness/import-prompts-copy.copy.md",
      "# harness/import-prompts-copy.ts\n\n## Confirm · one prompt\n\nImport prompt\n\n## Confirm · one prompt undoes newer changes\n\nImport prompt · 1 undoes newer changes\n",
    );

    expect(findOffenders(root)).toEqual([
      "packages/web/src/harness/withdraw-copy.copy.md:5: refreshed",
      "packages/web/src/harness/withdraw-copy.copy.md:10: fetched",
    ]);
  });

  it("refuses You can in a detail pane's paragraph, which names its foot control", () => {
    const sentence =
      'export const a = "You can update this target to v1.2.0.";\nexport const b = "You can\'t undo this.";\n';
    plant("packages/web/src/harness/stage-copy.ts", sentence);
    plant("packages/web/src/deploy-state/release-head-copy.ts", sentence);
    plant("packages/web/src/categories/pull-request-copy.ts", sentence);

    expect(findOffenders(root)).toEqual([
      "packages/web/src/deploy-state/release-head-copy.ts:1: You can",
      "packages/web/src/harness/stage-copy.ts:1: You can",
    ]);
  });

  it("runs as a command: silent exit 0 on a clean tree, exit 1 and one line per offender", () => {
    const run = () =>
      spawnSync(process.execPath, [guard, root], { encoding: "utf8" });

    expect(run()).toMatchObject({ status: 0, stdout: "" });

    plant(
      "packages/web/src/b-copy.ts",
      'export const n = 1;\nexport const b = "Maestro refreshed Inventory.";\n',
    );

    expect(run()).toMatchObject({
      status: 1,
      stdout: "packages/web/src/b-copy.ts:2: refreshed\n",
    });
  });
});
