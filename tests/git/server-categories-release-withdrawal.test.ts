import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stubGitConfig } from "../helpers/git-fixture";
import { git, rowsOf } from "../helpers/harness-stages";
import { FILE, useReleasedCategories } from "../helpers/released-categories";

describe("Withdraw from release on the Categories row of a real Harness", {
  timeout: 60_000,
}, () => {
  const released = useReleasedCategories();
  const {
    stages: h,
    mainFile,
    cloneFile,
    cloneStatus,
    mergedList,
    withdraw,
    releasedWith,
  } = released;

  describe("the withdrawal commit and the clone", () => {
    it("removes the file the latest release lacks, on main and in the clone, and a later Read leaves the clone there", async () => {
      const app = h.makeApp();
      await mergedList(app, ["Planning"]);

      const pressed = await withdraw(app);

      expect(pressed).toEqual({ status: 200, body: { name: "categories" } });
      expect(await mainFile()).toBeNull();
      expect(await cloneFile()).toBeNull();
      expect(await cloneStatus()).toBe("");
      await git(released.github, "pull", "-q", "origin", "main");
      await writeFile(join(released.github, "apm.yml"), "name: harness-2\n");
      await git(released.github, "commit", "-qam", "teammate");
      await git(released.github, "push", "origin", "main");
      const withdrawn = (await git(h.root, "rev-parse", "HEAD")).stdout;
      const after = await h.refresh(app);
      expect((await git(h.root, "rev-parse", "HEAD")).stdout).toBe(withdrawn);
      expect(rowsOf(after.stages.release)).toEqual([]);
    });

    it("sets a changed file back to the released one, on main and in the clone", async () => {
      const text = "version: 1\ncategories:\n  - Writing\nassignments: []\n";
      await releasedWith(text);
      const app = h.makeApp();
      await h.refresh(app);
      await mergedList(app, ["Planning"]);

      await withdraw(app);

      expect(await mainFile()).toBe(text);
      expect(await cloneFile()).toBe(text);
      expect(await cloneStatus()).toBe("");
    });

    it("sets a changed file back in a clone that checks files out with CRLF", async () => {
      const text = "version: 1\ncategories:\n  - Writing\nassignments: []\n";
      await releasedWith(text);
      const app = h.makeApp();
      await h.refresh(app);
      await mergedList(app, ["Planning"]);
      stubGitConfig([["core.autocrlf", "true"]]);
      await rm(join(h.root, FILE));
      await git(h.root, "checkout", "--", FILE);
      expect(await cloneFile()).toContain("  - Planning\r\n");

      await withdraw(app);

      expect(await mainFile()).toBe(text);
      expect(await cloneFile()).toBe(text.replaceAll("\n", "\r\n"));
      expect(await cloneStatus()).toBe("");
    });

    it("leaves a clone file that differs from the withdrawn one", async () => {
      const app = h.makeApp();
      await mergedList(app, ["Planning"]);
      await writeFile(join(h.root, FILE), "edited by hand\n", "utf8");

      await withdraw(app);

      expect(await mainFile()).toBeNull();
      expect(await cloneFile()).toBe("edited by hand\n");
    });
  });
});
