import type { CategoryList, HarnessCategories } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { InMemoryHarnessGit } from "../../packages/core/src/harness/harness-git.fake";
import { InMemoryFileSystem } from "../../packages/core/src/registry/file-system.fake";
import { inMemoryApp } from "../helpers/in-memory-app";

const HARNESS = "/harness";
const REPO = "/work/app";

const world = () => {
  const harness = new InMemoryHarnessGit();
  harness.commit("released", { tdd: "# tdd\n" });
  const release = [{ name: "v1.0.0", commit: "released" }];
  harness.tags = release;
  const app = inMemoryApp({
    env: {
      HOME: "/home",
      MAESTRO_HOME: "/maestro-home",
      MAESTRO_INVENTORY_PATH: HARNESS,
    },
    fs: new InMemoryFileSystem({
      directories: { [HARNESS]: HARNESS, [REPO]: REPO },
      files: {
        [`${REPO}/.git`]: "gitdir: elsewhere",
        [`${REPO}/apm.lock.yaml`]:
          "lockfile_version: '1'\ndependencies:\n- repo_url: acme/harness\n  name: harness\n  host: github.com\n  resolved_ref: v1.0.0\n  package_type: apm_package\n  deployed_files:\n  - .claude/skills/tdd/SKILL.md\n",
      },
    }),
    git: { harness },
  });
  const post = (path: string, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const cloneAgainWithoutConnection = () => {
    harness.tags = [];
    harness.fetched = false;
    harness.fetchOutcomes = ["offline"];
  };
  const reconnect = () => {
    harness.tags = release;
  };
  return { app, post, cloneAgainWithoutConnection, reconnect };
};

describe("a Harness whose releases were never read, without a connection", () => {
  it("keeps a released skill's category while another category is added", async () => {
    const { app, post, cloneAgainWithoutConnection, reconnect } = world();
    await post("/api/categories", { name: "Planning" });
    await post("/api/categories/assign", {
      items: [{ type: "skill", name: "tdd" }],
      category: "Planning",
    });

    cloneAgainWithoutConnection();
    expect((await post("/api/categories", { name: "Review" })).status).toBe(
      200,
    );
    reconnect();

    const list = (await (
      await app.request("/api/categories")
    ).json()) as CategoryList;
    expect(list.assignments).toEqual([
      { type: "skill", name: "tdd", category: "Planning" },
    ]);
  });

  it("reads the Harness categories as unread, not as none", async () => {
    const { app, cloneAgainWithoutConnection } = world();
    cloneAgainWithoutConnection();

    const response = await app.request("/api/categories/harness");

    expect(await response.json()).toEqual({
      kind: "unread",
    } satisfies HarnessCategories);
  });

  it("refuses an Update of a target as unreadable, not as never released", async () => {
    const { post, cloneAgainWithoutConnection } = world();
    await post("/api/registry/repos", { path: REPO });
    cloneAgainWithoutConnection();

    const response = await post("/api/deploy/update/preflight", {
      target: { kind: "repo", repoPath: REPO },
    });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 503,
      body: { error: "inventory-unreadable" },
    });
  });
});
