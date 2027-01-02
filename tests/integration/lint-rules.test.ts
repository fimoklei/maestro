import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const repo = resolve(import.meta.dirname, "../..");
const biome = resolve(repo, "node_modules/@biomejs/biome/bin/biome");

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-lint-rules-"));
  cpSync(join(repo, "biome.json"), join(root, "biome.json"));
  cpSync(join(repo, "biome-plugins"), join(root, "biome-plugins"), {
    recursive: true,
  });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function lint(path: string, source: string): string {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, source);
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [biome, "lint", "--vcs-enabled=false", "--max-diagnostics=50", path],
    { cwd: root, encoding: "utf8" },
  );
  return stdout + stderr;
}

describe("lint rules", () => {
  it("refuses a value import from core in web and allows a type import", () => {
    expect(
      lint(
        "packages/web/src/probe.ts",
        'import { deploy } from "@maestro/core";\nexport const d = deploy;\n',
      ),
    ).toContain("Web imports only types from @maestro/core");
    expect(
      lint(
        "packages/web/src/probe.ts",
        'import type { Skill } from "@maestro/core";\nexport type S = Skill;\n',
      ),
    ).not.toContain("Web imports only types from @maestro/core");
  });

  it("allows a value import from core outside web", () => {
    expect(
      lint(
        "packages/server/src/probe.ts",
        'import { deploy } from "@maestro/core";\nexport const d = deploy;\n',
      ),
    ).not.toContain("Web imports only types from @maestro/core");
  });

  it("refuses exec and shell: true when starting a process", () => {
    const output = lint(
      "packages/server/src/probe.ts",
      'import { exec, execFile } from "node:child_process";\nexecFile("git", ["status"], { shell: true });\nexec("ls");\n',
    );

    expect(output).toContain(
      "Start a process with execFile or spawn and an args array.",
    );
    expect(output).toContain("Remove shell: true.");
  });

  it("lets only the process module start a process in core", () => {
    const message = "Start a process through runProcess or runProcessBytes";
    const source =
      'import { execFile } from "node:child_process";\nexport const e = execFile;\n';

    expect(lint("packages/core/src/harness/probe.ts", source)).toContain(
      message,
    );
    expect(
      lint("packages/core/src/process/run-process.ts", source),
    ).not.toContain(message);
    expect(lint("packages/server/src/probe.ts", source)).not.toContain(message);
  });

  it.each([
    "packages/core/src/harness/probe.ts",
    "packages/core/src/filesystem/path-form.ts",
    "packages/core/src/process/run-process.ts",
    "packages/server/src/probe.ts",
    "packages/web/src/shell/probe.tsx",
    "packages/web/src/ui/search-rows.ts",
  ])("refuses the system's own path functions in %s", (path) => {
    const message = "Handle a path through filesystem/path-form.ts";

    for (const specifier of ["node:path", "path", "node:path/posix"]) {
      expect(
        lint(
          path,
          `import { join } from "${specifier}";\nexport const j = join;\n`,
        ),
      ).toContain(message);
    }
  });

  it("allows the system's own path functions in the Windows folder chooser and in a test", () => {
    const message = "Handle a path through filesystem/path-form.ts";
    const source =
      'import { win32 } from "node:path";\nexport const w = win32;\n';

    for (const path of [
      "packages/core/src/folder-chooser/windows-folder-chooser.ts",
      "packages/core/src/harness/probe.test.ts",
      "packages/web/src/probe.test.tsx",
    ]) {
      expect(lint(path, source)).not.toContain(message);
    }
  });

  it("keeps the other import restrictions beside the path restriction", () => {
    const start =
      'import { exec } from "node:child_process";\nexport const e = exec;\n';
    const search = 'import Fuse from "fuse.js";\nexport const f = Fuse;\n';

    expect(lint("packages/core/src/harness/probe.ts", start)).toContain(
      "Start a process through runProcess or runProcessBytes",
    );
    expect(lint("packages/server/src/probe.ts", start)).toContain(
      "Start a process with execFile or spawn and an args array.",
    );
    expect(lint("packages/web/src/probe.ts", search)).toContain(
      "Search through searchRows in ui/search-rows.ts.",
    );
  });

  it("lets only the search module import fuse.js", () => {
    const message = "Search through searchRows in ui/search-rows.ts.";
    const source = 'import Fuse from "fuse.js";\nexport const f = Fuse;\n';

    expect(lint("packages/web/src/skills/probe.ts", source)).toContain(message);
    expect(lint("packages/web/src/ui/probe.ts", source)).toContain(message);
    expect(lint("packages/web/src/ui/search-rows.ts", source)).not.toContain(
      message,
    );
  });

  it("refuses the hover card outside the shared building blocks", () => {
    const source =
      'import { HoverCard } from "../ui/hover-card";\nexport const h = HoverCard;\n';

    expect(lint("packages/web/src/harness/probe.tsx", source)).toContain(
      "Declare a card on the column",
    );
    expect(
      lint(
        "packages/web/src/ui/probe.tsx",
        'import { HoverCard } from "./hover-card";\nexport const h = HoverCard;\n',
      ),
    ).not.toContain("Declare a card on the column");
  });

  it("refuses a native title in a table cell and allows it elsewhere", () => {
    const cell =
      "export const c = (name: string) => <span title={name}>{name}</span>;\n";
    const message = "Mark the column name: true";

    expect(lint("packages/web/src/harness/probe-columns.tsx", cell)).toContain(
      message,
    );
    expect(lint("packages/web/src/harness/probe-cell.tsx", cell)).toContain(
      message,
    );
    expect(
      lint(
        "packages/web/src/harness/probe-columns.tsx",
        "export const c = (name: string) => <span>{name}</span>;\n",
      ),
    ).not.toContain(message);
    expect(lint("packages/web/src/harness/probe-pane.tsx", cell)).not.toContain(
      message,
    );
  });

  it("allows a component prop named title in a table cell", () => {
    expect(
      lint(
        "packages/web/src/harness/probe-cell.tsx",
        "export const c = (name: string) => <Pane title={name} />;\n",
      ),
    ).not.toContain("Mark the column name: true");
  });

  it("refuses the data table's card outside the shared building blocks and allows its types", () => {
    const message = "Only the data table draws";

    expect(
      lint(
        "packages/web/src/harness/probe.tsx",
        'import { DataTableCard } from "../ui/data-table-card";\nexport const h = DataTableCard;\n',
      ),
    ).toContain(message);
    expect(
      lint(
        "packages/web/src/harness/probe.tsx",
        'import type { DataTableCardContent } from "../ui/data-table-card";\nexport type H = DataTableCardContent;\n',
      ),
    ).not.toContain(message);
  });

  it("refuses a core test importing another folder's private file", () => {
    const message = "Test through the module's interface";
    const lintProbe = (source: string) =>
      lint("packages/core/src/harness/probe.test.ts", source);

    expect(
      lintProbe(
        'import { parseLockfile } from "../lockfile/lockfile";\nexport const p = parseLockfile;\n',
      ),
    ).toContain(message);
    expect(
      lintProbe(
        'import type { GitOrigin } from "../deploy/git-origin";\nexport type G = GitOrigin;\n',
      ),
    ).toContain(message);
    expect(
      lintProbe(
        'import D, { parseLockfile } from "../lockfile/lockfile";\nexport const p = [D, parseLockfile];\n',
      ),
    ).toContain(message);
    expect(
      lintProbe('export { parseLockfile } from "../lockfile/lockfile";\n'),
    ).toContain(message);
    expect(
      lint(
        "packages/core/src/harness/probe.ts",
        'import { parseLockfile } from "../lockfile/lockfile";\nexport const p = parseLockfile;\n',
      ),
    ).not.toContain(message);
  });

  it("excepts a listed import only, not the rest of its test file", () => {
    const message = "Test through the module's interface";
    const lintProbe = (source: string) =>
      lint("packages/core/src/registry/registry.test.ts", source);

    expect(
      lintProbe(
        'import { resolveInventoryPath } from "../inventory/resolve-inventory-path";\nexport const r = resolveInventoryPath;\n',
      ),
    ).not.toContain(message);
    expect(
      lintProbe(
        'import { parseLockfile } from "../lockfile/lockfile";\nexport const p = parseLockfile;\n',
      ),
    ).toContain(message);
  });

  it("allows a core test to import fakes, ports, shared helpers, its own folder and the entry point", () => {
    const message = "Test through the module's interface";
    const source = [
      'import { InMemoryFileSystem } from "../registry/file-system.fake";',
      'import type { ToolPresencePort } from "../tools/tool-presence-port";',
      'import { InFlightLocks } from "../deploy/in-flight-locks";',
      'import { ConfigStore } from "../registry/config-store";',
      'import { parseLockfile } from "../index.js";',
      'import { promoteSkill } from "./promote-skill";',
      "export const all = [InMemoryFileSystem, InFlightLocks, ConfigStore, parseLockfile, promoteSkill];",
      "export type T = ToolPresencePort;",
      "",
    ].join("\n");

    const output = lint("packages/core/src/harness/probe.test.ts", source);

    expect(output).not.toContain(message);
    expect(output).not.toContain("core-test-imports-interfaces-only errored");
  });

  it("refuses a file name that is not kebab-case", () => {
    expect(
      lint("packages/web/src/HarnessView.tsx", "export const a = 1;\n"),
    ).toContain("useFilenamingConvention");
  });
  it("refuses a focused or skipped test", () => {
    const output = lint(
      "packages/core/src/probe.test.ts",
      'import { it } from "vitest";\nit.only("a", () => {});\nit.skip("b", () => {});\n',
    );

    expect(output).toContain("lint/suspicious/noFocusedTests");
    expect(output).toContain("lint/suspicious/noSkippedTests");
  });

  it("refuses a test that mocks a module of this repo", () => {
    const message = "Test through the module's real collaborators";

    expect(
      lint(
        "packages/web/src/harness/probe.test.tsx",
        'import { vi } from "vitest";\nvi.mock("./harness-view-model", () => ({}));\n',
      ),
    ).toContain(message);
    expect(
      lint(
        "packages/core/src/probe.test.ts",
        'import { vi } from "vitest";\nvi.mock("../deploy/apm-cli-driver");\n',
      ),
    ).toContain(message);
    expect(
      lint(
        "packages/core/src/probe.test.ts",
        'import { vi } from "vitest";\nvi.mock("node:fs");\n',
      ),
    ).not.toContain(message);
  });

  it("refuses a floating promise and an always-true condition in a type-aware module, not elsewhere", () => {
    const source = [
      "async function load(): Promise<number> {",
      "  return 1;",
      "}",
      "load();",
      "export function f(value: string): string {",
      '  return value ?? "none";',
      "}",
      "",
    ].join("\n");
    const rules = [
      "lint/nursery/noFloatingPromises",
      "lint/suspicious/noUnnecessaryConditions",
    ];

    for (const module of [
      "packages/core/src/deploy/deploy-skill.ts",
      "packages/core/src/deploy/remove-deployed-skill.ts",
      "packages/core/src/harness/harness-stages.ts",
    ]) {
      const output = lint(module, source);
      for (const rule of rules) expect(output).toContain(rule);
    }
    const elsewhere = lint("packages/core/src/deploy/probe.ts", source);
    for (const rule of rules) expect(elsewhere).not.toContain(rule);
  });

  it("lets a web test stand in for the width only a browser measures", () => {
    expect(
      lint(
        "packages/web/src/ui/probe.test.tsx",
        'import { vi } from "vitest";\nvi.mock("./use-width-rem", () => ({ useWidthRem: () => 26 }));\n',
      ),
    ).not.toContain("Test through the module's real collaborators");
  });

  it("lets only the http module of web call fetch", () => {
    const message = "Request the server through api/http.ts";
    const source = 'export const load = () => fetch("/api/health");\n';

    expect(lint("packages/web/src/skills/probe.tsx", source)).toContain(
      message,
    );
    expect(lint("packages/web/src/api/http.ts", source)).not.toContain(message);
    expect(
      lint("packages/web/src/skills/probe.test.tsx", source),
    ).not.toContain(message);
  });

  it("refuses a retry on one query or mutation and allows a field of that name", () => {
    const message = "Leave retry to the query client";

    for (const source of [
      'export const o = queryOptions({ queryKey: ["a"], retry: 3 });\n',
      'export const o = () => useQuery({ queryKey: ["a"], retry: true });\n',
      "export const o = () => useMutation({ retry: 1 });\n",
    ]) {
      expect(lint("packages/web/src/skills/probe.ts", source)).toContain(
        message,
      );
    }
    expect(
      lint(
        "packages/web/src/skills/probe.ts",
        "export const row = { retry: true };\n",
      ),
    ).not.toContain(message);
  });

  it("keeps queries and interaction steps out of a story", () => {
    const query = "A story takes its server data through args";
    const play = "A story documents a state; test the interaction";

    expect(
      lint(
        "packages/web/src/ui/probe.stories.tsx",
        'import { useQuery } from "@tanstack/react-query";\nexport const q = useQuery;\n',
      ),
    ).toContain(query);
    expect(
      lint(
        "packages/web/src/ui/probe.stories.tsx",
        "export const Open = { play: async () => {} };\n",
      ),
    ).toContain(play);
    expect(
      lint(
        "packages/web/src/ui/probe.stories.tsx",
        "export const Open = { args: { open: true } };\n",
      ),
    ).not.toContain(play);
  });

  it("refuses a second state, router or component library in web", () => {
    const message = "Web already has TanStack Query, react-router and ui/";

    for (const library of [
      "zustand",
      "@reduxjs/toolkit",
      "@mui/material",
      "@mantine/core",
      "wouter",
    ]) {
      expect(
        lint(
          "packages/web/src/ui/probe.ts",
          `import { a } from "${library}";\nexport const b = a;\n`,
        ),
      ).toContain(message);
    }
    expect(
      lint(
        "packages/web/src/ui/probe.ts",
        'import { Link } from "react-router";\nexport const b = Link;\n',
      ),
    ).not.toContain(message);
  });

  it("refuses a GitHub token name in product code and allows it in a test", () => {
    const message = "Maestro never reads or passes on a GitHub token";

    for (const source of [
      "export const t = process.env.GITHUB_TOKEN;\n",
      'export const t = process.env["GH_TOKEN"];\n',
      'export const env = { GITHUB_APM_PAT: "x" };\n',
    ]) {
      expect(lint("packages/core/src/deploy/probe.ts", source)).toContain(
        message,
      );
      expect(
        lint("packages/core/src/deploy/probe.test.ts", source),
      ).not.toContain(message);
    }
  });

  it("refuses a test title that starts with should", () => {
    const message = "State the behaviour: drop should from the title";

    expect(
      lint(
        "packages/core/src/probe.test.ts",
        'import { it } from "vitest";\nit("should refuse a link", () => {});\n',
      ),
    ).toContain(message);
    expect(
      lint(
        "packages/core/src/probe.test.ts",
        'import { it } from "vitest";\nit("names what a pane should have", () => {});\n',
      ),
    ).not.toContain(message);
  });

  it("refuses an absence check whose pattern must match the whole text", () => {
    const message = "This check passes while the words are on screen";
    const absence = (pattern: string, matcher = "not.toHaveTextContent") =>
      lint(
        "packages/web/src/probe.test.tsx",
        `import { expect } from "vitest";\nexpect(\n  document.body,\n).${matcher}(\n  ${pattern},\n);\n`,
      );

    expect(absence("/^deploy it again$/i")).toContain(message);
    expect(absence("/^Deploy it again$/")).toContain(message);
    expect(absence("/deploy it again/i")).not.toContain(message);
    expect(absence("/^Deploy/")).not.toContain(message);
    expect(absence("/^Deployed$/", "toHaveTextContent")).not.toContain(message);
  });
});
