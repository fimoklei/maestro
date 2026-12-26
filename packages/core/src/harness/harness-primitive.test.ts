import { describe, expect, it } from "vitest";
import {
  parseProposalBranch,
  parseTreeListing,
  primitivePath,
  primitivesIn,
  proposalBranch,
  proposalCompareUrl,
} from "./harness-primitive";

const origin = { host: "github.com", ownerRepo: "acme/harness" };

const entry = (mode: string, object: string, hash: string, name: string) =>
  `${mode} ${object} ${hash}\t${name}\0`;

describe("primitivePath", () => {
  it("places a skill as a folder and a prompt as one markdown file", () => {
    expect(primitivePath({ type: "skill", name: "tdd" })).toBe(
      ".apm/skills/tdd",
    );
    expect(primitivePath({ type: "prompt", name: "pr-review" })).toBe(
      ".maestro/prompts/pr-review.md",
    );
  });
});

describe("proposalBranch", () => {
  it("names the branch after the skill it carries", () => {
    expect(proposalBranch({ type: "skill", name: "tdd" })).toBe("maestro/tdd");
  });

  it("gives a prompt its own branch family, so it never shares a skill's branch", () => {
    expect(proposalBranch({ type: "prompt", name: "tdd" })).toBe(
      "maestro/prompt.tdd",
    );
  });
});

describe("parseProposalBranch", () => {
  it("reads a plain branch as a skill and a prompt-family branch as a prompt", () => {
    expect(parseProposalBranch("tdd")).toEqual({ type: "skill", name: "tdd" });
    expect(parseProposalBranch("prompt.tdd")).toEqual({
      type: "prompt",
      name: "tdd",
    });
  });

  it("skips any other dotted branch", () => {
    expect(parseProposalBranch("release.2")).toBeNull();
    expect(parseProposalBranch("prompt.")).toBeNull();
  });
});

describe("proposalCompareUrl", () => {
  it("opens GitHub's pull-request form from the default branch to the proposal branch", () => {
    expect(
      proposalCompareUrl(origin, "main", { type: "skill", name: "tdd" }),
    ).toBe(
      "https://github.com/acme/harness/compare/main...maestro/tdd?expand=1",
    );
    expect(
      proposalCompareUrl(origin, "main", { type: "prompt", name: "tdd" }),
    ).toBe(
      "https://github.com/acme/harness/compare/main...maestro/prompt.tdd?expand=1",
    );
  });

  it("escapes a default branch whose name carries a url character", () => {
    expect(
      proposalCompareUrl(origin, "release/2.0 rc", {
        type: "skill",
        name: "tdd",
      }),
    ).toBe(
      "https://github.com/acme/harness/compare/release%2F2.0%20rc...maestro/tdd?expand=1",
    );
  });
});

const primitives = (listing: string) => {
  const entries = parseTreeListing(listing);
  return entries === null ? null : primitivesIn(entries);
};

describe("primitives in a tree listing", () => {
  it("lists every folder in the skills folder as a skill", () => {
    expect(
      primitives(
        entry("040000", "tree", "t1", ".apm/skills/tdd") +
          entry("100644", "blob", "b1", ".apm/skills/README.md"),
      ),
    ).toEqual([{ type: "skill", name: "tdd", hash: "t1" }]);
  });

  it("lists only markdown files as prompts, named without the extension", () => {
    expect(
      primitives(
        entry("100644", "blob", "b1", ".maestro/prompts/pr-review.md") +
          entry("100755", "blob", "b2", ".maestro/prompts/run.md") +
          entry("100644", "blob", "b3", ".maestro/prompts/notes.txt") +
          entry("120000", "blob", "b4", ".maestro/prompts/linked.md") +
          entry("040000", "tree", "t1", ".maestro/prompts/nested.md"),
      ),
    ).toEqual([
      { type: "prompt", name: "pr-review", hash: "b1" },
      { type: "prompt", name: "run", hash: "b2" },
    ]);
  });

  it("keeps a badly named prompt, so a listing never filters on validity", () => {
    expect(
      primitives(
        entry("100644", "blob", "b1", ".maestro/prompts/PR Review.md"),
      ),
    ).toEqual([{ type: "prompt", name: "PR Review", hash: "b1" }]);
  });

  it("lists nothing for a file outside the two folders", () => {
    expect(
      primitives(entry("100644", "blob", "b1", ".maestro/categories.yml")),
    ).toEqual([]);
  });

  it("refuses a listing it does not recognise", () => {
    expect(primitives("garbage\0")).toBeNull();
  });
});
