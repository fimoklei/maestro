import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { stubGitConfig } from "../helpers/git-fixture";
import {
  DEFAULT_BRANCH,
  useScaffoldSandbox,
} from "../helpers/scaffold-sandbox";

describe("connecting a Harness URL again", () => {
  const sandbox = useScaffoldSandbox();
  const {
    git,
    read,
    makeApp,
    post,
    offerFor,
    connect,
    commit,
    colleaguePushes,
    setUpWithoutPush,
    stateOfClone,
    expectRefusedUnchanged,
    found,
  } = sandbox;

  describe("when GitHub had a commit but no Harness", () => {
    beforeEach(async () => {
      await colleaguePushes({ "notes.md": "first\n" });
      await offerFor(makeApp());
    });

    const colleagueContinues = async (files: Record<string, string>) => {
      const colleague = join(sandbox.base, "colleague");
      await commit(colleague, files, "More from a colleague");
      await git(colleague, "push", sandbox.remote, DEFAULT_BRANCH);
    };

    it("brings the clone up to date before the offer, so the set-up lands", async () => {
      await colleagueContinues({ "notes.md": "second\n" });

      const app = makeApp();
      const offered = await offerFor(app);

      const tip = await read(sandbox.remote, "rev-parse", DEFAULT_BRANCH);
      expect(await read(sandbox.clone, "rev-parse", "HEAD")).toBe(tip);
      const res = await post(app, "/api/harness/scaffold", { path: offered });
      expect(res.status).toBe(200);
      expect(
        await read(sandbox.remote, "rev-parse", `${DEFAULT_BRANCH}^`),
      ).toBe(tip);
    });

    it("offers a set-up that never reached GitHub again and pushes the commit that is there", async () => {
      await setUpWithoutPush();
      const setUp = await read(sandbox.clone, "rev-parse", "HEAD");

      const app = makeApp();
      const res = await post(app, "/api/harness/scaffold", {
        path: await offerFor(app),
      });

      expect(await res.json()).toMatchObject({
        outcome: "scaffolded",
        inventoryPath: sandbox.clone,
      });
      expect(await read(sandbox.remote, "rev-parse", DEFAULT_BRANCH)).toBe(
        setUp,
      );
      expect(
        await read(sandbox.remote, "rev-list", "--count", DEFAULT_BRANCH),
      ).toBe("2");
      expect(await connect(makeApp())).toMatchObject(found());
    });

    it("refuses an unpushed set-up once GitHub has a Harness of its own", async () => {
      await setUpWithoutPush();
      await colleagueContinues({ "apm.yml": "dependencies: []\n" });

      await expectRefusedUnchanged();
    });

    it("connects a Harness on another branch without reaching GitHub", async () => {
      await git(sandbox.clone, "checkout", "-b", "feature");
      await commit(sandbox.clone, { "apm.yml": "dependencies: []\n" }, "Mine");
      const before = await stateOfClone();
      await rename(sandbox.remote, join(sandbox.base, "unreachable.git"));

      expect(await connect(makeApp())).toMatchObject(found());
      expect(await stateOfClone()).toEqual(before);
    });

    it("connects an unpushed set-up by its folder without an offer", async () => {
      await setUpWithoutPush();

      expect(await connect(makeApp(), sandbox.clone)).toMatchObject(found());
    });

    it("connects the Harness that has landed since", async () => {
      await writeFile(join(sandbox.clone, "draft.md"), "mine\n", "utf8");
      await colleagueContinues({ "apm.yml": "dependencies: []\n" });

      expect(await connect(makeApp())).toMatchObject(found());
      expect(await readFile(join(sandbox.clone, "draft.md"), "utf8")).toBe(
        "mine\n",
      );
    });

    it.each(["apm.yml", "other.md"])(
      "refuses instead of stashing an edit that a commit with %s would replace",
      async (alsoPushed) => {
        stubGitConfig([["merge.autoStash", "true"]]);
        await writeFile(join(sandbox.clone, "notes.md"), "mine\n", "utf8");
        await colleagueContinues({
          "notes.md": "second\n",
          [alsoPushed]: "dependencies: []\n",
        });

        await expectRefusedUnchanged();

        expect(await readFile(join(sandbox.clone, "notes.md"), "utf8")).toBe(
          "mine\n",
        );
      },
    );

    it("keeps an ignored file that a later commit would replace", async () => {
      await writeFile(
        join(sandbox.clone, ".git", "info", "exclude"),
        "draft.md\n",
        "utf8",
      );
      await writeFile(join(sandbox.clone, "draft.md"), "mine\n", "utf8");
      await colleagueContinues({
        "apm.yml": "dependencies: []\n",
        "draft.md": "theirs\n",
      });

      await expectRefusedUnchanged();

      expect(await readFile(join(sandbox.clone, "draft.md"), "utf8")).toBe(
        "mine\n",
      );
    });

    it("connects a clone on another branch without own commits", async () => {
      await git(sandbox.clone, "checkout", "-b", "feature");
      await colleagueContinues({ "apm.yml": "dependencies: []\n" });

      expect(await connect(makeApp())).toMatchObject(found());
      expect(await read(sandbox.clone, "symbolic-ref", "--short", "HEAD")).toBe(
        "feature",
      );
    });

    it("refuses a clone on another branch with its own commit", async () => {
      await git(sandbox.clone, "checkout", "-b", "feature");
      await commit(sandbox.clone, { "mine.md": "mine\n" }, "Mine");
      await colleagueContinues({ "apm.yml": "dependencies: []\n" });

      await expectRefusedUnchanged();
    });

    it("leaves a clone alone whose apm.yml was deleted by hand", async () => {
      await colleagueContinues({ "apm.yml": "dependencies: []\n" });
      await connect(makeApp());
      await rm(join(sandbox.clone, "apm.yml"));
      await colleagueContinues({ "notes.md": "second\n" });

      await expectRefusedUnchanged();
    });
  });
});
