import { describe, expect, it } from "vitest";
import {
  commitFiles,
  forgedCommits,
  incompleteList,
  movesOnlyReadmeRange,
  pullCommits,
  strayCommits,
} from "../../scripts/apm-bot-commits.mjs";

const FIXTURES_BOT = "41898282+github-actions[bot]@users.noreply.github.com";
const RENOVATE = "29139614+renovate[bot]@users.noreply.github.com";

const commit = (
  sha: string,
  author: string,
  committer: { email: string; login: string | null },
  verification: { verified: boolean; reason: string },
) => ({
  sha,
  commit: {
    author: { email: author },
    committer: { email: committer.email },
    verification,
  },
  committer: committer.login === null ? null : { login: committer.login },
});

const bots = [FIXTURES_BOT, RENOVATE];
const webFlow = { email: "noreply@github.com", login: "web-flow" };
const signed = { verified: true, reason: "valid" };

describe("forgedCommits", () => {
  it("trusts a fixture commit the CI job made through the API, signed by GitHub", () => {
    expect(
      forgedCommits(bots, [commit("a1", FIXTURES_BOT, webFlow, signed)]),
    ).toEqual([]);
  });

  it("trusts Renovate's own commit, signed by GitHub", () => {
    expect(
      forgedCommits(bots, [commit("b2", RENOVATE, webFlow, signed)]),
    ).toEqual([]);
  });

  it("leaves a commit by anyone else to Renovate, which never automerges it", () => {
    const agent = { email: "agent@example.com", login: null };
    expect(
      forgedCommits(bots, [
        commit("c3", "agent@example.com", agent, {
          verified: false,
          reason: "unsigned",
        }),
      ]),
    ).toEqual([]);
  });

  it("names an unsigned commit that claims the fixtures bot's email", () => {
    const local = { email: FIXTURES_BOT, login: "github-actions[bot]" };
    expect(
      forgedCommits(bots, [
        commit("d4", FIXTURES_BOT, local, {
          verified: false,
          reason: "unsigned",
        }),
      ]),
    ).toEqual(["d4"]);
  });

  it("names a commit that claims Renovate's email with a signature GitHub cannot verify", () => {
    expect(
      forgedCommits(bots, [
        commit("e5", RENOVATE, webFlow, { verified: false, reason: "invalid" }),
      ]),
    ).toEqual(["e5"]);
  });

  it("names a commit that claims the fixtures bot as committer only", () => {
    const local = { email: FIXTURES_BOT, login: "github-actions[bot]" };
    expect(
      forgedCommits(bots, [
        commit("f6", "agent@example.com", local, {
          verified: false,
          reason: "unsigned",
        }),
      ]),
    ).toEqual(["f6"]);
  });

  it("names a bot commit signed by someone other than GitHub", () => {
    const signer = { email: FIXTURES_BOT, login: "github-actions[bot]" };
    expect(
      forgedCommits(bots, [commit("g7", FIXTURES_BOT, signer, signed)]),
    ).toEqual(["g7"]);
  });

  it("matches the bot emails whatever their case", () => {
    expect(
      forgedCommits(bots, [
        commit("h8", FIXTURES_BOT.toUpperCase(), webFlow, {
          verified: false,
          reason: "unsigned",
        }),
      ]),
    ).toEqual(["h8"]);
  });
});

describe("incompleteList", () => {
  const listed = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ sha: String(index) }));

  it("accepts a list that holds every commit the pull request counts", () => {
    expect(incompleteList(3, listed(3))).toBeNull();
  });

  it("refuses a list shorter than the pull request's commit count", () => {
    expect(incompleteList(4, listed(3))).toBe(
      "the pull request counts 4 commits, the list holds 3",
    );
  });

  it("refuses a list at the endpoint's cap of 250, which may hide more", () => {
    expect(incompleteList(250, listed(250))).toBe(
      "the pull request counts 250 commits, more than the endpoint lists",
    );
  });

  it("refuses a commit count that is not a number", () => {
    expect(incompleteList("3", listed(3))).toBe(
      "the pull request's commit count is not a whole number",
    );
  });
});

describe("strayCommits", () => {
  const scopes = [
    { email: FIXTURES_BOT, paths: ["tests/fixtures/"], readmeRange: false },
    { email: RENOVATE, paths: ["apm-range.json"], readmeRange: true },
  ];
  const by = (sha: string, author: string) =>
    commit(sha, author, webFlow, signed);
  const changed =
    (files: Record<string, string[]>) =>
    (sha: string): string[] =>
      files[sha] ?? [];

  const never = () => false;
  const always = () => true;

  it("trusts Renovate's commit that also moves the apm range in the readme", () => {
    expect(
      strayCommits(
        scopes,
        [by("i9", RENOVATE)],
        changed({ i9: ["apm-range.json", "README.md"] }),
        always,
      ),
    ).toEqual([]);
  });

  it("names a Renovate commit that changes anything else in the readme", () => {
    expect(
      strayCommits(
        scopes,
        [by("j1", RENOVATE)],
        changed({ j1: ["apm-range.json", "README.md"] }),
        never,
      ),
    ).toEqual(["j1"]);
  });

  it("names a fixtures bot commit that touches the readme, whatever it changes", () => {
    expect(
      strayCommits(
        scopes,
        [by("k2", FIXTURES_BOT)],
        changed({ k2: ["README.md"] }),
        always,
      ),
    ).toEqual(["k2"]);
  });

  it("trusts a fixtures bot commit that changes only fixtures", () => {
    expect(
      strayCommits(
        scopes,
        [by("a1", FIXTURES_BOT)],
        changed({ a1: ["tests/fixtures/apm/0.39.1/install.json"] }),
        never,
      ),
    ).toEqual([]);
  });

  it("trusts Renovate's commit that changes only apm-range.json", () => {
    expect(
      strayCommits(
        scopes,
        [by("b2", RENOVATE)],
        changed({ b2: ["apm-range.json"] }),
        never,
      ),
    ).toEqual([]);
  });

  it("names a fixtures bot commit that changes a file outside the fixtures", () => {
    expect(
      strayCommits(
        scopes,
        [by("c3", FIXTURES_BOT)],
        changed({ c3: ["tests/fixtures/a.json", "scripts/apm-gate.mjs"] }),
        never,
      ),
    ).toEqual(["c3"]);
  });

  it("names a Renovate commit that changes more than apm-range.json", () => {
    expect(
      strayCommits(
        scopes,
        [by("d4", RENOVATE)],
        changed({ d4: ["apm-range.json", "renovate.json"] }),
        never,
      ),
    ).toEqual(["d4"]);
  });

  it("names a fixtures bot commit that touches apm-range.json, Renovate's file", () => {
    expect(
      strayCommits(
        scopes,
        [by("e5", FIXTURES_BOT)],
        changed({ e5: ["apm-range.json"] }),
        never,
      ),
    ).toEqual(["e5"]);
  });

  it("holds a commit that claims both bots to the paths both allow", () => {
    const both = commit(
      "f6",
      RENOVATE,
      { email: FIXTURES_BOT, login: null },
      signed,
    );
    expect(
      strayCommits(scopes, [both], changed({ f6: ["apm-range.json"] }), never),
    ).toEqual(["f6"]);
  });

  it("matches a path by its folder, not by a shared prefix", () => {
    expect(
      strayCommits(
        scopes,
        [by("g7", FIXTURES_BOT)],
        changed({ g7: ["tests/fixtures-evil/a.json"] }),
        never,
      ),
    ).toEqual(["g7"]);
  });

  it("reads no files of a commit by anyone else", () => {
    const agent = { email: "agent@example.com", login: null };
    const unread = (sha: string): string[] => {
      throw new Error(`read ${sha}`);
    };
    expect(
      strayCommits(
        scopes,
        [commit("h8", "agent@example.com", agent, signed)],
        unread,
        never,
      ),
    ).toEqual([]);
  });
});

describe("movesOnlyReadmeRange", () => {
  const line = (floor: string, ceiling: string, tail = "The script warns.") =>
    `- APM ${floor} to ${ceiling}. ${tail}`;
  const was = line("0.39.1", "0.40.3");
  const readme = (patch: string | undefined, more = {}) => [
    { files: [{ filename: "README.md", status: "modified", patch, ...more }] },
  ];
  const patch = (...lines: string[]) =>
    ["@@ -1,3 +1,3 @@", " - macOS", ...lines, " - git"].join("\n");
  const bump = patch(`-${was}`, `+${line("0.39.1", "0.41.0")}`);

  it("accepts a readme whose one change is the newest supported apm", () => {
    expect(movesOnlyReadmeRange(readme(bump))).toBe(true);
  });

  it.each([
    ["the oldest supported apm", [`-${was}`, `+${line("0.40.0", "0.41.0")}`]],
    [
      "the words after the range",
      [`-${was}`, `+${line("0.39.1", "0.41.0", "Run this.")}`],
    ],
    ["a line beside it", [`-${was}`, `+${line("0.39.1", "0.41.0")}`, "+new"]],
    ["another line", ["-curl a", "+curl b"]],
    ["the range only by removing it", [`-${was}`]],
  ])("refuses a readme that changes %s", (_, lines) => {
    expect(movesOnlyReadmeRange(readme(patch(...lines)))).toBe(false);
  });

  it("refuses a readme whose patch GitHub leaves out", () => {
    expect(movesOnlyReadmeRange(readme(undefined))).toBe(false);
  });

  it("refuses another file moved over the readme", () => {
    expect(
      movesOnlyReadmeRange(readme(bump, { previous_filename: "a.md" })),
    ).toBe(false);
  });
});

describe("commitFiles", () => {
  const page = (...filenames: string[]) => ({
    files: filenames.map((filename) => ({ filename })),
  });

  it("reads the file names across every page of a commit", () => {
    expect(
      commitFiles([page("apm-range.json"), page("tests/fixtures/a.json")]),
    ).toEqual(["apm-range.json", "tests/fixtures/a.json"]);
  });

  it.each([
    ["not a list of pages", { files: [] }],
    ["a page without files", [{}]],
    ["a file without a name", [{ files: [{ status: "added" }] }]],
    ["a name that is not a string", [{ files: [{ filename: 7 }] }]],
    [
      "a rename without its former name",
      [{ files: [{ filename: "tests/fixtures/a.txt", status: "renamed" }] }],
    ],
    [
      "a former name that is not a string",
      [{ files: [{ filename: "tests/fixtures/a.txt", previous_filename: 7 }] }],
    ],
  ])("refuses %s", (_, pages) => {
    expect(() => commitFiles(pages)).toThrow("unexpected commit shape");
  });

  it("names both sides of a renamed file, so a move out of scope is seen", () => {
    expect(
      commitFiles([
        {
          files: [
            {
              filename: "tests/fixtures/a.txt",
              previous_filename: "scripts/a.mjs",
              status: "renamed",
            },
          ],
        },
      ]),
    ).toEqual(["tests/fixtures/a.txt", "scripts/a.mjs"]);
  });

  it("refuses a commit at the endpoint's cap of 3000 files, which may hide more", () => {
    const names = Array.from({ length: 3000 }, (_, i) => `tests/fixtures/${i}`);
    expect(() => commitFiles([page(...names)])).toThrow(
      "the commit lists 3000 files, more than the endpoint returns",
    );
  });
});

describe("pullCommits", () => {
  const signedCommit = commit("a1", RENOVATE, webFlow, signed);

  it("reads the commits across every page of the list", () => {
    expect(
      pullCommits([[signedCommit], [{ ...signedCommit, sha: "b2" }]]),
    ).toEqual([signedCommit, { ...signedCommit, sha: "b2" }]);
  });

  it.each([
    ["not a list of pages", { sha: "a1" }],
    ["a commit without its sha", [[{ commit: {}, committer: null }]]],
    [
      "an email that is not a string",
      [
        [
          {
            ...signedCommit,
            commit: { ...signedCommit.commit, author: { email: 7 } },
          },
        ],
      ],
    ],
    [
      "a verification that is not a boolean",
      [
        [
          {
            ...signedCommit,
            commit: {
              ...signedCommit.commit,
              verification: { verified: "true", reason: "valid" },
            },
          },
        ],
      ],
    ],
  ])("refuses %s", (_, pages) => {
    expect(() => pullCommits(pages)).toThrow("unexpected commit shape");
  });
});
