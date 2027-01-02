import { rm } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { removeGitIdentity } from "../helpers/git-fixture";
import {
  git,
  type HarnessStagesApp,
  request,
  rowsOf,
} from "../helpers/harness-stages";
import { proposeCategories } from "../helpers/propose-categories";
import { useReleaseWithdrawal } from "../helpers/release-withdrawal";

const MISSING = { status: 409, body: { error: "git-identity-missing" } };
const CATEGORIES_BRANCH = "maestro/list.categories";

describe("an action that commits on a clone without a git author", {
  timeout: 60_000,
}, () => {
  const { stages, post, mergeEdit, confirmationOf } = useReleaseWithdrawal();
  const { writeSkill, makeApp, refresh, promote } = stages;

  const remoteRefs = async () =>
    (await git(stages.remote, "for-each-ref")).stdout;

  const answered = async (response: Response) => ({
    status: response.status,
    body: await response.json(),
  });

  const expectRefusedUnpushed = async (
    press: () => Response | Promise<Response>,
  ) => {
    await removeGitIdentity(stages.root);
    const before = await remoteRefs();
    expect(await answered(await press())).toEqual(MISSING);
    expect(await remoteRefs()).toBe(before);
  };

  const remoteTreeOf = async (app: HarnessStagesApp, name: string) =>
    rowsOf((await refresh(app)).stages.proposal).find(
      (row) => row.name === name,
    )?.remoteTree;

  const nameCategory = (app: HarnessStagesApp, name: string) =>
    post(app, "/api/categories", { name });

  it("refuses Propose change", async () => {
    await writeSkill("tdd", "edited on disk");

    await expectRefusedUnpushed(() => promote(makeApp(), "tdd"));
  });

  it("refuses Propose change on a skill whose newest shared commit is the operator's own", async () => {
    await mergeEdit();
    await git(stages.root, "reset", "-q", "--hard", "HEAD^");
    await writeSkill("tdd", "edited further on disk");

    await expectRefusedUnpushed(() => promote(makeApp(), "tdd"));
  });

  it("refuses to propose a deletion", async () => {
    const app = makeApp();
    await rm(join(stages.root, ".apm", "skills", "tdd"), { recursive: true });
    const seenRemoteTree = await remoteTreeOf(app, "tdd");

    await expectRefusedUnpushed(() =>
      post(app, "/api/harness/promote/deletion", {
        name: "tdd",
        seenRemoteTree,
      }),
    );
  });

  it("starts no run for Propose changes", async () => {
    const app = makeApp();
    await writeSkill("tdd", "edited on disk");
    await writeSkill("grill", "a new skill");

    await expectRefusedUnpushed(() =>
      post(app, "/api/harness/promote/batch", {
        items: [
          { type: "skill", name: "tdd", change: "edit" },
          { type: "skill", name: "grill", change: "addition" },
        ],
      }),
    );
    const running = await app.request("/api/harness/promote/batch");
    expect(await running.json()).toEqual({ running: null });
  });

  it("refuses a pull request for the Harness categories", async () => {
    const app = makeApp();
    await nameCategory(app, "Planning");

    await expectRefusedUnpushed(() => proposeCategories(app));
  });

  it("keeps the branch of a closed categories pull request", async () => {
    const app = makeApp();
    await nameCategory(app, "Planning");
    expect((await proposeCategories(app)).status).toBe(200);
    const branch = `refs/heads/${CATEGORIES_BRANCH}`;
    const old = (await git(stages.remote, "rev-parse", branch)).stdout.trim();
    stages.answer([
      request({
        state: "closed",
        headBranch: CATEGORIES_BRANCH,
        headCommit: old,
      }),
    ]);
    await nameCategory(app, "Writing");

    await expectRefusedUnpushed(() => proposeCategories(app));
    expect((await git(stages.remote, "rev-parse", branch)).stdout.trim()).toBe(
      old,
    );
  });

  it("refuses Withdraw from release", async () => {
    const app = makeApp();
    await mergeEdit();
    await refresh(app);
    const confirmation = await confirmationOf(
      await post(app, "/api/harness/release/withdraw/check", { name: "tdd" }),
    );

    await expectRefusedUnpushed(() =>
      post(app, "/api/harness/release/withdraw", { name: "tdd", confirmation }),
    );
  });

  it("proposes with an author that only the GIT_* variables name", async () => {
    await removeGitIdentity(stages.root);
    for (const role of ["AUTHOR", "COMMITTER"]) {
      vi.stubEnv(`GIT_${role}_NAME`, "Fixture");
      vi.stubEnv(`GIT_${role}_EMAIL`, "fixture@example.invalid");
    }
    await writeSkill("tdd", "edited on disk");

    expect((await promote(makeApp(), "tdd")).status).toBe(200);
  });
});
