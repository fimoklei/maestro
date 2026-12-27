import { describe, expect, it, vi } from "vitest";
import { GhCliAdapter } from "./gh-cli-adapter";

type RunCall = {
  file: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  timeout?: number;
};

const origin = { host: "github.com", ownerRepo: "fimoklei/harness" };

const BRANCH = "maestro/agent-native-cli";

const mergedNodeWithDeletedBranch = {
  number: 8,
  url: "https://github.com/fimoklei/harness/pull/8",
  state: "MERGED",
  mergedAt: "2026-09-04T17:30:12Z",
  isDraft: false,
  reviewDecision: null,
  reviewRequests: {
    pageInfo: {
      hasNextPage: false,
    },
    nodes: [],
  },
  headRefName: "maestro/agent-native-cli",
  headRefOid: "a7cbf2efbd0eb978503342906593ef81ca724894",
  baseRefName: "main",
  headRepository: {
    name: "harness",
  },
  headRepositoryOwner: {
    login: "fimoklei",
  },
  author: {
    __typename: "User",
    login: "fimoklei",
  },
  title: "Promote skill: agent-native-cli",
};

const openForkNode = {
  number: 15268,
  url: "https://github.com/cli/cli/pull/15268",
  state: "OPEN",
  mergedAt: null,
  isDraft: false,
  reviewDecision: "REVIEW_REQUIRED",
  reviewRequests: {
    pageInfo: {
      hasNextPage: false,
    },
    nodes: [
      {
        requestedReviewer: {
          __typename: "User",
          login: "sergiou87",
        },
      },
      {
        requestedReviewer: null,
      },
    ],
  },
  headRefName: "bagtoad/ma-09-scoped-ssh",
  headRefOid: "8664c6f9a4eeea25ddca7b81c87ed86e329e453a",
  baseRefName: "bagtoad/ma-08-owner-bindings",
  headRepository: {
    name: "cli",
  },
  headRepositoryOwner: {
    login: "cli",
  },
  author: {
    __typename: "User",
    login: "BagToad",
  },
  title:
    "Add opt-in scoped SSH routing (`--ssh-host` inside `[includeIf]`) and `gh auth git-ssh`",
};

const botNode = {
  number: 2133,
  url: "https://github.com/fimoklei/maestro/pull/2133",
  state: "OPEN",
  mergedAt: null,
  isDraft: false,
  reviewDecision: null,
  reviewRequests: {
    pageInfo: {
      hasNextPage: false,
    },
    nodes: [],
  },
  headRefName: "renovate/dev-tooling",
  headRefOid: "7a988968be73e83e7a1d1cf08f9fb32cc26240c9",
  baseRefName: "main",
  headRepository: {
    name: "maestro",
  },
  headRepositoryOwner: {
    login: "fimoklei",
  },
  author: {
    __typename: "Bot",
    login: "renovate",
  },
  title: "chore(deps): update dev tooling",
};

const answerOf = (
  ...branches: { nodes: unknown[]; hasNextPage?: boolean }[]
): string =>
  JSON.stringify({
    data: {
      repository: Object.fromEntries(
        branches.map(({ nodes, hasNextPage = false }, index) => [
          `b${index}`,
          { pageInfo: { hasNextPage }, nodes },
        ]),
      ),
    },
  });

const answer = (...nodes: unknown[]): string => answerOf({ nodes });

function fakeRun(stdout: string | ((args: string[]) => string)) {
  const calls: RunCall[] = [];
  const run = async (
    file: string,
    args: string[],
    options: { env: NodeJS.ProcessEnv; timeout?: number },
  ) => {
    calls.push({ file, args, env: options.env, timeout: options.timeout });
    return {
      stdout: typeof stdout === "string" ? stdout : stdout(args),
      stderr: "",
    };
  };
  return { calls, run };
}

function failingRun(error: unknown) {
  const calls: RunCall[] = [];
  const run = async (
    file: string,
    args: string[],
    options: { env: NodeJS.ProcessEnv; timeout?: number },
  ) => {
    calls.push({ file, args, env: options.env, timeout: options.timeout });
    throw error;
  };
  return { calls, run };
}

const exitError = (code: number, stderr: string) =>
  Object.assign(new Error("gh failed"), { code, stdout: "", stderr });

const readOne = async (node: unknown) => {
  const { run } = fakeRun(answer(node));
  return await new GhCliAdapter({ run }).readReviews(origin, [BRANCH]);
};

const branchesAsked = (args: string[]): string[] =>
  args
    .filter((arg) => /^b\d+=/.test(arg))
    .map((arg) => arg.slice(arg.indexOf("=") + 1));

const answerPerBranch = (args: string[]): string =>
  answerOf(
    ...branchesAsked(args).map((branch, index) => ({
      nodes: [
        {
          ...mergedNodeWithDeletedBranch,
          number: (Number(branch.split("-").at(-1)) + 1) * 1000 + index,
          headRefName: branch,
        },
      ],
    })),
  );

describe("GhCliAdapter.readReviews", () => {
  it("asks for the given branches' requests in every state, in one GraphQL call to the origin", async () => {
    const { calls, run } = fakeRun(answerOf({ nodes: [] }, { nodes: [] }));

    await new GhCliAdapter({ run }).readReviews(origin, [
      "maestro/tdd",
      "maestro/prompt.review",
    ]);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.file).toBe("gh");
    const args = calls[0]?.args ?? [];
    expect(args.slice(0, 2)).toEqual(["api", "graphql"]);
    expect(args).toContain("owner=fimoklei");
    expect(args).toContain("name=harness");
    expect(branchesAsked(args)).toEqual([
      "maestro/tdd",
      "maestro/prompt.review",
    ]);
    const query = args.find((arg) => arg.startsWith("query=")) ?? "";
    expect(query).toContain("states: [OPEN, CLOSED, MERGED]");
    expect(query).not.toContain("maestro/tdd");
    expect(query).toContain("$b1: String!");
    expect(query).toContain("headRefName: $b1");
  });

  it("asks once per branch however often a caller names it", async () => {
    const { calls, run } = fakeRun(answerOf({ nodes: [] }));

    await new GhCliAdapter({ run }).readReviews(origin, [BRANCH, BRANCH]);

    expect(branchesAsked(calls[0]?.args ?? [])).toEqual([BRANCH]);
  });

  it("answers no branches with no requests, asking gh nothing", async () => {
    const { calls, run } = fakeRun("");

    const result = await new GhCliAdapter({ run }).readReviews(origin, []);

    expect(result).toEqual({ outcome: "read", requests: [] });
    expect(calls).toHaveLength(0);
  });

  it("reads more branches than one call carries in several calls, each request once", async () => {
    const branches = Array.from(
      { length: 120 },
      (_, index) => `maestro/skill-${index}`,
    );
    const { calls, run } = fakeRun(answerPerBranch);

    const result = await new GhCliAdapter({ run }).readReviews(
      origin,
      branches,
    );

    expect(calls.length).toBeGreaterThan(1);
    expect(calls.flatMap((call) => branchesAsked(call.args)).sort()).toEqual(
      [...branches].sort(),
    );
    expect(
      result.outcome === "read"
        ? result.requests.map((request) => request.headBranch).sort()
        : [],
    ).toEqual([...branches].sort());
  });

  it("fails the whole read when one of several calls fails", async () => {
    const branches = Array.from(
      { length: 120 },
      (_, index) => `maestro/skill-${index}`,
    );
    let call = 0;
    const { run } = fakeRun((args) => {
      call += 1;
      return call === 2 ? "not json" : answerPerBranch(args);
    });

    const result = await new GhCliAdapter({ run }).readReviews(
      origin,
      branches,
    );

    expect(result).toEqual({ outcome: "failed" });
  });

  it("disables prompts and bounds execution time", async () => {
    const { calls, run } = fakeRun(answer());

    await new GhCliAdapter({ run }).readReviews(origin, [BRANCH]);

    expect(calls[0]?.env.GH_PROMPT_DISABLED).toBe("1");
    expect(calls[0]?.timeout).toBeGreaterThan(0);
  });

  it("passes ambient environment and no credential of its own", async () => {
    vi.stubEnv("GH_PROMPT_DISABLED", undefined);
    vi.stubEnv("NO_COLOR", undefined);
    const { calls, run } = fakeRun(answer());

    await new GhCliAdapter({ run }).readReviews(origin, [BRANCH]);

    const added = Object.entries(calls[0]?.env ?? {}).filter(
      ([key, value]) => process.env[key] !== value,
    );
    expect(added).toEqual([
      ["GH_PROMPT_DISABLED", "1"],
      ["NO_COLOR", "1"],
    ]);
  });

  it("never sends a request to a host other than github.com", async () => {
    const { calls, run } = fakeRun(answer());

    const result = await new GhCliAdapter({ run }).readReviews(
      { host: "github.example.com", ownerRepo: "acme/harness" },
      [BRANCH],
    );

    expect(result).toEqual({ outcome: "unavailable", reason: "no-gh" });
    expect(calls).toHaveLength(0);
  });

  it("turns a captured node into typed review facts, skipping a reviewer GitHub hides", async () => {
    const result = await readOne(openForkNode);

    expect(result).toEqual({
      outcome: "read",
      requests: [
        {
          number: 15268,
          url: "https://github.com/cli/cli/pull/15268",
          state: "open",
          draft: false,
          decision: "review-required",
          reviewers: [{ kind: "user", login: "sergiou87" }],
          headOwner: "cli",
          headRepo: "cli",
          headBranch: "bagtoad/ma-09-scoped-ssh",
          headCommit: "8664c6f9a4eeea25ddca7b81c87ed86e329e453a",
          baseBranch: "bagtoad/ma-08-owner-bindings",
          author: "BagToad",
          title: openForkNode.title,
        },
      ],
    });
  });

  it("finds a merged request whose branch GitHub deleted, with no verdict", async () => {
    const result = await readOne(mergedNodeWithDeletedBranch);

    expect(result).toMatchObject({
      outcome: "read",
      requests: [
        {
          number: 8,
          state: "merged",
          decision: null,
          reviewers: [],
          headBranch: BRANCH,
        },
      ],
    });
  });

  it("reads every request a branch carried", async () => {
    const { run } = fakeRun(
      answer(mergedNodeWithDeletedBranch, {
        ...mergedNodeWithDeletedBranch,
        number: 15,
      }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toMatchObject({
      outcome: "read",
      requests: [{ number: 8 }, { number: 15 }],
    });
  });

  it("fails the read when a branch has more requests than one answer holds, never reading part", async () => {
    const { run } = fakeRun(
      answerOf({ nodes: [mergedNodeWithDeletedBranch], hasNextPage: true }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("fails the read when a request has more reviewers than one answer holds", async () => {
    const result = await readOne({
      ...openForkNode,
      reviewRequests: {
        ...openForkNode.reviewRequests,
        pageInfo: { hasNextPage: true },
      },
    });

    expect(result).toEqual({ outcome: "failed" });
  });

  it("fails the read when the answer leaves out a branch it was asked for", async () => {
    const { run } = fakeRun(answerOf({ nodes: [] }));

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      "maestro/tdd",
      "maestro/review",
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("fails the read on a requested user without a login", async () => {
    const result = await readOne({
      ...openForkNode,
      reviewRequests: {
        pageInfo: { hasNextPage: false },
        nodes: [{ requestedReviewer: { __typename: "User" } }],
      },
    });

    expect(result).toEqual({ outcome: "failed" });
  });

  it("fails the read on an origin that names no single repository", async () => {
    const { calls, run } = fakeRun(answer());

    const result = await new GhCliAdapter({ run }).readReviews(
      { host: "github.com", ownerRepo: "fimoklei/harness/extra" },
      [BRANCH],
    );

    expect(result).toEqual({ outcome: "failed" });
    expect(calls).toHaveLength(0);
  });

  it("names a requested team by its organisation and slug", async () => {
    const result = await readOne({
      ...openForkNode,
      reviewRequests: {
        pageInfo: { hasNextPage: false },
        nodes: [
          {
            requestedReviewer: {
              __typename: "Team",
              combinedSlug: "acme/core",
            },
          },
        ],
      },
    });

    expect(result).toMatchObject({
      requests: [{ reviewers: [{ kind: "team", slug: "acme/core" }] }],
    });
  });

  it("reads an app's request with its prefixed login, so a bot's row never fails the read", async () => {
    const result = await readOne(botNode);

    expect(result).toMatchObject({
      outcome: "read",
      requests: [{ number: 2133, author: "app/renovate" }],
    });
  });

  it("reads a deleted account's request as ghost's", async () => {
    const result = await readOne({
      ...mergedNodeWithDeletedBranch,
      author: { __typename: "User", login: "ghost" },
    });

    expect(result).toMatchObject({
      outcome: "read",
      requests: [{ number: 8, author: "ghost" }],
    });
  });

  it("reads a request with no author as ghost's", async () => {
    const result = await readOne({
      ...mergedNodeWithDeletedBranch,
      author: null,
    });

    expect(result).toMatchObject({
      outcome: "read",
      requests: [{ number: 8, author: "ghost" }],
    });
  });

  it.each([
    [
      "an author login carrying prose",
      { __typename: "User", login: "run this\nnow" },
    ],
    ["an app login with a path", { __typename: "Bot", login: "../x" }],
    ["an empty author login", { __typename: "User", login: "" }],
    [
      "an author login of 40 characters",
      { __typename: "User", login: "a".repeat(40) },
    ],
    ["a missing author", undefined],
  ])("fails the read on %s", async (_, author) => {
    const result = await readOne({ ...mergedNodeWithDeletedBranch, author });

    expect(result).toEqual({ outcome: "failed" });
  });

  it.each([
    ["a missing title", undefined],
    ["a title that is not text", 42],
  ])("fails the read on %s", async (_, title) => {
    const result = await readOne({ ...mergedNodeWithDeletedBranch, title });

    expect(result).toEqual({ outcome: "failed" });
  });

  it("reads a branch without requests as a complete answer of none", async () => {
    const { run } = fakeRun(answer());

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "read", requests: [] });
  });

  it("fails the read on output that is not JSON", async () => {
    const { run } = fakeRun("To get started with GitHub CLI, please run:");

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("fails the whole read when one node fails the shape", async () => {
    const { run } = fakeRun(
      answer(mergedNodeWithDeletedBranch, { ...openForkNode, url: 42 }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("fails the read on a state GitHub has never answered", async () => {
    const result = await readOne({
      ...mergedNodeWithDeletedBranch,
      state: "DRAFT",
    });

    expect(result).toEqual({ outcome: "failed" });
  });

  it("reads CLOSED without a merge time as closed", async () => {
    const result = await readOne({
      ...mergedNodeWithDeletedBranch,
      state: "CLOSED",
      mergedAt: null,
    });

    expect(result).toMatchObject({ requests: [{ state: "closed" }] });
  });

  it.each([
    ["MERGED", null, "merged"],
    ["CLOSED", "2026-09-04T17:30:12Z", "merged"],
    ["OPEN", "2026-09-04T17:30:12Z", "merged"],
  ])(
    "reads state %s with mergedAt %s as %s, never failing the read over the disagreement",
    async (state, mergedAt, reading) => {
      const { run } = fakeRun(
        answer(
          { ...mergedNodeWithDeletedBranch, state, mergedAt },
          {
            ...mergedNodeWithDeletedBranch,
            number: 9,
            state: "OPEN",
            mergedAt: null,
          },
        ),
      );

      const result = await new GhCliAdapter({ run }).readReviews(origin, [
        BRANCH,
      ]);

      expect(result).toMatchObject({
        outcome: "read",
        requests: [{ state: reading }, { number: 9, state: "open" }],
      });
    },
  );

  it("fails the read on a request url outside github.com", async () => {
    const { run } = fakeRun(
      answer({
        ...mergedNodeWithDeletedBranch,
        url: "javascript:alert(1)//github.com/a/b/pull/1",
      }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it.each([
    ["a head branch carrying prose", { headRefName: "run this\nnow" }],
    ["a head branch with a double dot", { headRefName: "maestro/../x" }],
    ["a base branch with a colon", { baseRefName: "https://x" }],
    ["an empty base branch", { baseRefName: "" }],
    ["a head branch ending in .lock", { headRefName: "maestro/x.lock" }],
    ["a head branch ending in a dot", { headRefName: "maestro/x." }],
    ["a head branch with a leading slash", { headRefName: "/maestro/x" }],
    ["a head branch with a trailing slash", { headRefName: "maestro/x/" }],
    ["a head branch with a double slash", { headRefName: "maestro//x" }],
    ["a head branch part starting with a dot", { headRefName: "maestro/.x" }],
    ["a base branch that is a lone @", { baseRefName: "@" }],
  ])("fails the read on %s", async (_, over) => {
    const { run } = fakeRun(
      answer({ ...mergedNodeWithDeletedBranch, ...over }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("reads a branch name git accepts, dots and @ included", async () => {
    const { run } = fakeRun(
      answer({
        ...mergedNodeWithDeletedBranch,
        headRefName: "maestro/v1.2@x",
        baseRefName: "main",
      }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toMatchObject({
      requests: [{ headBranch: "maestro/v1.2@x", baseBranch: "main" }],
    });
  });

  it("fails the read on a head commit that is not a full object name", async () => {
    const { run } = fakeRun(
      answer({ ...mergedNodeWithDeletedBranch, headRefOid: "a7cbf2e" }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("reports a missing gh as an unavailable capability", async () => {
    const { run } = failingRun(
      Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "unavailable", reason: "no-gh" });
  });

  it("reports an unauthenticated gh as an unavailable capability", async () => {
    const { run } = failingRun(
      exitError(
        4,
        "To get started with GitHub CLI, please run:  gh auth login",
      ),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "unavailable", reason: "no-answer" });
  });

  it("reports an unreachable host as an unavailable capability", async () => {
    const { run } = failingRun(
      exitError(
        1,
        "error connecting to api.github.com\ncheck your internet connection",
      ),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "unavailable", reason: "no-answer" });
  });

  it("reports a run cut off by the timeout as an unavailable capability", async () => {
    const { run } = failingRun(
      Object.assign(new Error("timed out"), { killed: true, stderr: "" }),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "unavailable", reason: "no-answer" });
  });

  it("reports a rejected credential as a failed read", async () => {
    const { run } = failingRun(
      exitError(
        1,
        "HTTP 401: Bad credentials (https://api.github.com/graphql)",
      ),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("reports an unreachable repository as a failed read, with no cause invented", async () => {
    const { run } = failingRun(
      exitError(
        1,
        "GraphQL: Could not resolve to a Repository with the name 'fimoklei/harness'. (repository)",
      ),
    );

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("lets no word of gh's own output cross the port", async () => {
    const stderr =
      "HTTP 401: Bad credentials at https://api.github.com/graphql";
    const { run } = failingRun(exitError(1, stderr));

    const result = await new GhCliAdapter({ run }).readReviews(origin, [
      BRANCH,
    ]);

    expect(JSON.stringify(result)).not.toContain("Bad credentials");
    expect(JSON.stringify(result)).not.toContain("api.github.com");
  });
});

describe("GhCliAdapter writes", () => {
  it("opens a request over a named branch, never the current one", async () => {
    const { calls, run } = fakeRun(
      "https://github.com/fimoklei/harness/pull/9\n",
    );

    const result = await new GhCliAdapter({ run }).createRequest(origin, {
      head: "maestro/tdd",
      base: "main",
      title: "Promote skill: tdd",
      body: "Proposed from the Maestro cockpit.",
    });

    expect(result).toEqual({
      ok: true,
      number: 9,
      url: "https://github.com/fimoklei/harness/pull/9",
    });
    expect(calls[0]?.args).toEqual([
      "pr",
      "create",
      "--repo",
      "fimoklei/harness",
      "--head",
      "maestro/tdd",
      "--base",
      "main",
      "--title",
      "Promote skill: tdd",
      "--body",
      "Proposed from the Maestro cockpit.",
    ]);
    expect(calls[0]?.env.GH_PROMPT_DISABLED).toBe("1");
    expect(calls[0]?.timeout).toBeGreaterThan(0);
  });

  it("reads the opened request's link whatever case GitHub gives the repository", async () => {
    const { run } = fakeRun("https://github.com/Fimoklei/Harness/pull/12\n");

    const result = await new GhCliAdapter({ run }).createRequest(origin, {
      head: "maestro/tdd",
      base: "main",
      title: "Add skill: tdd",
      body: "Proposed from the Maestro cockpit.",
    });

    expect(result).toEqual({
      ok: true,
      number: 12,
      url: "https://github.com/Fimoklei/Harness/pull/12",
    });
  });

  it.each([
    ["no link at all", ""],
    ["another repository's request", "https://github.com/acme/other/pull/9\n"],
    ["a page that is no request", "https://github.com/fimoklei/harness/9\n"],
    [
      "words around the link",
      "Warning: 1 uncommitted change\nhttps://github.com/fimoklei/harness/pull/9\n",
    ],
    ["a link to another host", "https://evil.example/fimoklei/harness/pull/9"],
  ])(
    "reports an opened request with %s as failed, letting nothing cross",
    async (_case, stdout) => {
      const { run } = fakeRun(stdout);

      const result = await new GhCliAdapter({ run }).createRequest(origin, {
        head: "maestro/tdd",
        base: "main",
        title: "Add skill: tdd",
        body: "Proposed from the Maestro cockpit.",
      });

      expect(result).toEqual({ ok: false, error: "failed" });
    },
  );

  it("reopens and closes a request by its number, keeping the branch", async () => {
    const reopen = fakeRun("");
    const close = fakeRun("");

    await new GhCliAdapter({ run: reopen.run }).reopenRequest(origin, 45);
    await new GhCliAdapter({ run: close.run }).closeRequest(origin, 45);

    expect(reopen.calls[0]?.args).toEqual([
      "pr",
      "reopen",
      "45",
      "--repo",
      "fimoklei/harness",
    ]);
    expect(close.calls[0]?.args).toEqual([
      "pr",
      "close",
      "45",
      "--repo",
      "fimoklei/harness",
    ]);
  });

  it("retitles a request by its number, sending no body", async () => {
    const { calls, run } = fakeRun(
      "https://github.com/fimoklei/harness/pull/45\n",
    );

    const result = await new GhCliAdapter({ run }).editRequest(origin, 45, {
      title: "Delete skill: tdd",
    });

    expect(result).toEqual({ ok: true });
    expect(calls[0]?.args).toEqual([
      "pr",
      "edit",
      "45",
      "--repo",
      "fimoklei/harness",
      "--title",
      "Delete skill: tdd",
    ]);
    expect(calls[0]?.env.GH_PROMPT_DISABLED).toBe("1");
  });

  it("sends no write to a host other than github.com", async () => {
    const elsewhere = { host: "github.example.com", ownerRepo: "acme/harness" };
    const create = fakeRun("");
    const reopen = fakeRun("");
    const close = fakeRun("");
    const edit = fakeRun("");

    const results = [
      await new GhCliAdapter({ run: create.run }).createRequest(elsewhere, {
        head: "maestro/tdd",
        base: "main",
        title: "t",
        body: "b",
      }),
      await new GhCliAdapter({ run: reopen.run }).reopenRequest(elsewhere, 45),
      await new GhCliAdapter({ run: close.run }).closeRequest(elsewhere, 45),
      await new GhCliAdapter({ run: edit.run }).editRequest(elsewhere, 45, {
        title: "t",
      }),
    ];

    expect(results).toEqual([
      { ok: false, error: "unavailable" },
      { ok: false, error: "unavailable" },
      { ok: false, error: "unavailable" },
      { ok: false, error: "unavailable" },
    ]);
    expect([create.calls, reopen.calls, close.calls, edit.calls]).toEqual([
      [],
      [],
      [],
      [],
    ]);
  });

  it("reports a write GitHub refused as failed, and an unaskable one as unavailable", async () => {
    const refused = failingRun(
      exitError(1, "GraphQL: Pull request is closed (repository)"),
    );
    const missing = failingRun(
      Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" }),
    );

    expect(
      await new GhCliAdapter({ run: refused.run }).reopenRequest(origin, 45),
    ).toEqual({ ok: false, error: "failed" });
    expect(
      await new GhCliAdapter({ run: missing.run }).closeRequest(origin, 45),
    ).toEqual({ ok: false, error: "unavailable" });
  });

  it("lets no word of gh's own output cross a refused write", async () => {
    const { run } = failingRun(
      exitError(
        1,
        "HTTP 403: Resource not accessible by personal access token",
      ),
    );

    const result = await new GhCliAdapter({ run }).closeRequest(origin, 45);

    expect(JSON.stringify(result)).not.toContain("personal access token");
  });
});
describe("GhCliAdapter.readViewer", () => {
  // Captured verbatim from `gh api --hostname github.com user --jq '{login}'`
  // (gh 2.101.0).
  const viewerCapture = '{"login":"fimoklei"}\n';

  it("reads the signed-in login in one call to github.com", async () => {
    const { calls, run } = fakeRun(viewerCapture);

    const result = await new GhCliAdapter({ run }).readViewer(origin);

    expect(result).toEqual({ outcome: "read", login: "fimoklei" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.file).toBe("gh");
    expect(calls[0]?.args).toEqual([
      "api",
      "--hostname",
      "github.com",
      "user",
      "--jq",
      "{login}",
    ]);
    expect(calls[0]?.env.GH_PROMPT_DISABLED).toBe("1");
    expect(calls[0]?.timeout).toBeGreaterThan(0);
  });

  it("never asks a host other than github.com", async () => {
    const { calls, run } = fakeRun(viewerCapture);

    const result = await new GhCliAdapter({ run }).readViewer({
      host: "gitlab.com",
      ownerRepo: "fimoklei/harness",
    });

    expect(result).toEqual({ outcome: "unavailable" });
    expect(calls).toHaveLength(0);
  });

  it("fails the read on a login GitHub could not have issued", async () => {
    const { run } = fakeRun('{"login":"not a login"}');

    const result = await new GhCliAdapter({ run }).readViewer(origin);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("fails the read on an app login, since no app signs in", async () => {
    const { run } = fakeRun('{"login":"app/renovate"}');

    const result = await new GhCliAdapter({ run }).readViewer(origin);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("fails the read on output that is not JSON", async () => {
    const { run } = fakeRun("fimoklei\n");

    const result = await new GhCliAdapter({ run }).readViewer(origin);

    expect(result).toEqual({ outcome: "failed" });
  });

  it("reports an unauthenticated gh as an unavailable capability", async () => {
    const { run } = failingRun(
      exitError(
        4,
        "To get started with GitHub CLI, please run:  gh auth login",
      ),
    );

    const result = await new GhCliAdapter({ run }).readViewer(origin);

    expect(result).toEqual({ outcome: "unavailable" });
  });

  it("reports a rejected credential as a failed read", async () => {
    const { run } = failingRun(
      exitError(1, "HTTP 401: Bad credentials (https://api.github.com/user)"),
    );

    const result = await new GhCliAdapter({ run }).readViewer(origin);

    expect(result).toEqual({ outcome: "failed" });
  });
});
