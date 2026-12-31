import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, expect } from "vitest";
import { stubGitConfig } from "./git-fixture";
import {
  git,
  type HarnessStagesApp,
  request,
  useHarnessStages,
} from "./harness-stages";
import { preparedTree } from "./prepared-tree";
import { proposeCategories } from "./propose-categories";

const NAME = "maestro/list.categories";
export const BRANCH = `refs/heads/${NAME}`;
export const FILE = ".maestro/categories.yml";

export function useReleasedCategories() {
  const h = useHarnessStages();
  let github = "";

  const prepare = preparedTree();

  beforeEach(async () => {
    stubGitConfig([["core.autocrlf", "false"]]);
    github = h.teammatePath;
    await prepare(h.base, async () => {
      await git(h.remote, "config", "receive.denyNonFastForwards", "true");
      await h.cloneTeammate();
      await git(h.root, "config", "core.excludesFile", "/dev/null");
    });
  });

  const post = async (app: HarnessStagesApp, path: string, body: unknown) => {
    const res = await app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as unknown };
  };

  const onRemote = async (...args: string[]) =>
    (await git(h.remote, ...args)).stdout.trim();

  const mainFile = async () =>
    git(h.remote, "show", `refs/heads/main:${FILE}`).then(
      ({ stdout }) => stdout,
      () => null,
    );

  const cloneFile = () =>
    readFile(join(h.root, FILE), "utf8").catch(() => null);

  const cloneStatus = async () =>
    (
      await git(h.root, "status", "--porcelain", "--untracked-files=all")
    ).stdout.trim();

  const mergeOnGitHub = async () => {
    await git(github, "fetch", "origin");
    await git(github, "checkout", "-B", "main", "origin/main");
    await git(github, "merge", "--no-ff", "-m", "Merge", `origin/${NAME}`);
    await git(github, "push", "origin", "main");
  };

  const mergedList = async (app: HarnessStagesApp, names: string[]) => {
    for (const name of names) {
      await post(app, "/api/categories", { name });
    }
    expect((await proposeCategories(app)).status).toBe(200);
    const head = await onRemote("rev-parse", BRANCH);
    await mergeOnGitHub();
    h.answer([
      request({
        number: 45,
        url: "https://github.com/acme/harness/pull/45",
        state: "merged",
        headBranch: NAME,
        headCommit: head,
      }),
    ]);
    await git(h.root, "pull", "-q", "--ff-only", "origin", "main");
    await h.refresh(app);
    expect(await cloneFile()).toBe(await mainFile());
  };

  const withdraw = async (app: HarnessStagesApp) => {
    const checked = await post(app, "/api/harness/release/withdraw/check", {
      type: "categories",
    });
    expect(checked.status).toBe(200);
    return post(app, "/api/harness/release/withdraw", {
      type: "categories",
      confirmation: (checked.body as { confirmation: string }).confirmation,
    });
  };

  const releasedWith = async (text: string) => {
    await git(github, "fetch", "origin");
    await git(github, "checkout", "-B", "main", "origin/main");
    await mkdir(join(github, ".maestro"), { recursive: true });
    await writeFile(join(github, FILE), text, "utf8");
    await git(github, "add", FILE);
    await git(github, "commit", "-m", "Set Harness categories");
    await git(github, "tag", "v0.2.0");
    await git(github, "push", "--tags", "origin", "main");
  };

  return {
    stages: h,
    get github() {
      return github;
    },
    post,
    onRemote,
    mainFile,
    cloneFile,
    cloneStatus,
    mergeOnGitHub,
    mergedList,
    withdraw,
    releasedWith,
  };
}
