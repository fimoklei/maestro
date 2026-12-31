import { describe, expect, it } from "vitest";
import { proposeCategories } from "../helpers/propose-categories";
import {
  BRANCH,
  FILE,
  useReleasedCategories,
} from "../helpers/released-categories";

describe("Withdraw from release on the Categories row of a real Harness", {
  timeout: 60_000,
}, () => {
  const released = useReleasedCategories();
  const {
    stages: h,
    post,
    onRemote,
    mainFile,
    mergeOnGitHub,
    mergedList,
    withdraw,
  } = released;

  describe("a new pull request after the withdrawal", () => {
    const shownChange = async () => {
      const base = await onRemote("merge-base", "refs/heads/main", BRANCH);
      return onRemote("diff", "--name-only", base, BRANCH);
    };

    it.each([
      ["the same list", [] as string[], "  - Planning"],
      ["another list", ["Writing"], "  - Writing"],
    ])(
      "shows the whole change and merges clean with %s",
      async (_, more, expected) => {
        const app = h.makeApp();
        await mergedList(app, ["Planning"]);
        await withdraw(app);
        await h.refresh(app);
        for (const name of more) {
          await post(app, "/api/categories", { name });
        }

        const created = await proposeCategories(app);
        const shown = await shownChange();
        await mergeOnGitHub();

        expect(created.status).toBe(200);
        expect(shown).toBe(FILE);
        expect(await mainFile()).toContain(expected);
      },
    );
  });
});
