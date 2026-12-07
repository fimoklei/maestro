import { describe, expect, it } from "vitest";
import { InMemoryHarnessGit, skillRef } from "./harness-git.fake";
import { readOwnChanges } from "./own-change";

const promptRef = (name: string) => ({ type: "prompt" as const, name });

const laggingClone = () => {
  const git = new InMemoryHarnessGit().settled({ tdd: "old" }, "base");
  git.commit(
    "merged",
    { tdd: "merged" },
    {
      parent: "base",
      prompts: { brief: "Merged prompt." },
    },
  );
  git.tip = "merged";
  return git;
};

describe("readOwnChanges", () => {
  it("finds no own change in a lagging clone that holds the merged files uncommitted", async () => {
    const git = laggingClone();
    git.working = { tdd: "merged" };
    git.workingPrompts = { brief: "Merged prompt." };

    const own = await readOwnChanges(git, git.root);

    expect(own.isOwnChange(skillRef("tdd"))).toBe(false);
    expect(own.isOwnChange(promptRef("brief"))).toBe(false);
  });

  it("finds an own change where the clone differs from the next release and from its start", async () => {
    const git = laggingClone();
    git.working = { tdd: "mine" };
    git.workingPrompts = { brief: "My prompt." };

    const own = await readOwnChanges(git, git.root);

    expect(own.isOwnChange(skillRef("tdd"))).toBe(true);
    expect(own.isOwnChange(promptRef("brief"))).toBe(true);
  });

  it("finds no own change where the clone holds what its proposal holds", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "old" }, "base");
    git.commit("tdd-tip", { tdd: "proposed" }, { parent: "base" });
    git.promote = { tdd: "tdd-tip" };
    git.working = { tdd: "proposed" };

    const own = await readOwnChanges(git, git.root);

    expect(own.isOwnChange(skillRef("tdd"))).toBe(false);
  });

  it("finds an own change where the clone moved on from its proposal", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "old" }, "base");
    git.commit("tdd-tip", { tdd: "proposed" }, { parent: "base" });
    git.promote = { tdd: "tdd-tip" };
    git.working = { tdd: "proposed, then edited" };

    const own = await readOwnChanges(git, git.root);

    expect(own.isOwnChange(skillRef("tdd"))).toBe(true);
  });

  it("counts every item as an own change when the clone can't be read", async () => {
    const git = laggingClone();
    git.working = { tdd: "merged" };
    git.unreadable.add("base");

    const own = await readOwnChanges(git, git.root);

    expect(own.isOwnChange(skillRef("tdd"))).toBe(true);
    expect(own.isOwnChange(promptRef("brief"))).toBe(true);
  });
});
