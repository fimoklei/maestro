import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { findOffenders as commentGuard } from "../../scripts/comment-guard.mjs";
import { checkRatchet as commentRatchet } from "../../scripts/comment-ratchet.mjs";
import { checkRatchet as copyCatalogueRatchet } from "../../scripts/copy-catalogue-ratchet.mjs";
import { checkRatchet as copyDuplicateRatchet } from "../../scripts/copy-duplicate-ratchet.mjs";
import { findOffenders as copyGuard } from "../../scripts/copy-guard.mjs";
import { checkRatchet as copyLiteralRatchet } from "../../scripts/copy-literal-ratchet.mjs";
import { checkRatchet as copySeparatorRatchet } from "../../scripts/copy-separator-ratchet.mjs";
import { findOffenders as designGuard } from "../../scripts/design-guard.mjs";
import { checkRatchet as suppressionRatchet } from "../../scripts/suppression-ratchet.mjs";
import { checkRatchet as typedResponseRatchet } from "../../scripts/typed-response-ratchet.mjs";
import { makeSourceTree, plantIn } from "../helpers/source-tree";

let root: string;

beforeEach(() => {
  root = makeSourceTree("lint-ignored-files");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const WEB = "packages/web/src";

it.each([
  {
    name: "comment-guard",
    check: commentGuard,
    file: "a.ts",
    offence: "// See LEARNINGS.md.\n",
  },
  {
    name: "comment-ratchet",
    check: commentRatchet,
    file: "a.ts",
    offence: "// one\n",
  },
  {
    name: "suppression-ratchet",
    check: suppressionRatchet,
    file: "a.ts",
    offence: "// @ts-ignore\n",
  },
  {
    name: "copy-guard",
    check: copyGuard,
    file: "a-copy.ts",
    offence: 'export const a = "Maestro refreshed Inventory.";\n',
  },
  {
    name: "copy-catalogue-ratchet",
    check: copyCatalogueRatchet,
    file: "a.test.ts",
    offence: 'see("Copy your work first.");\n',
  },
  {
    name: "copy-literal-ratchet",
    check: copyLiteralRatchet,
    file: "a.tsx",
    offence: "export const A = () => <p>Read just now</p>;\n",
  },
  {
    name: "copy-duplicate-ratchet",
    check: copyDuplicateRatchet,
    file: "a-copy.ts",
    offence: 'export const A = "Folder path";\n',
  },
  {
    name: "copy-separator-ratchet",
    check: copySeparatorRatchet,
    file: "a-copy.ts",
    offence: 'export const A = "Name | Status";\n',
  },
  {
    name: "typed-response-ratchet",
    check: typedResponseRatchet,
    file: "a.test.tsx",
    offence: "jsonResponse({ a: 1 });\n",
  },
  {
    name: "design-guard",
    check: designGuard,
    file: "a.ts",
    offence: 'import { toast } from "sonner";\n',
  },
])(
  "$name reports a tracked and a new file, and skips an ignored one",
  ({ check, file, offence }) => {
    plantIn(root, ".gitignore", "prototype/\n");
    plantIn(root, `${WEB}/z-copy.copy.md`, "Copy your work first.\n");
    plantIn(root, `${WEB}/tracked/${file}`, offence);
    execFileSync("git", ["add", "-A"], { cwd: root, stdio: "pipe" });
    plantIn(root, `${WEB}/added/${file}`, offence);
    plantIn(root, `${WEB}/prototype/${file}`, offence);

    const report = check(root).join("\n");

    expect(report).toContain(`${WEB}/tracked/${file}`);
    expect(report).toContain(`${WEB}/added/${file}`);
    expect(report).not.toContain("prototype");
  },
);

it("skips a file deleted from disk that git still lists", () => {
  plantIn(root, `${WEB}/a.ts`, "// one\n");
  execFileSync("git", ["add", "-A"], { cwd: root, stdio: "pipe" });
  rmSync(join(root, `${WEB}/a.ts`));

  expect(commentRatchet(root)).toEqual([]);
});
