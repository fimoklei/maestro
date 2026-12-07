import { z } from "zod";
import type { GitOrigin } from "../deploy/git-origin";
import { normalizeCommandOutput } from "../normalize-command-output";
import {
  createProcessRunner,
  type ProcessFailure,
  type ProcessRunner,
  type RunFn,
  runProcess,
} from "../process/run-process";
import type {
  HarnessReviewPort,
  HarnessReviewRead,
  NewReviewRequest,
  RequestedReviewer,
  ReviewCreateOutcome,
  ReviewDecision,
  ReviewFailure,
  ReviewRequest,
  ReviewWriteOutcome,
  ViewerRead,
} from "./harness-review-port";

const REQUESTS_PER_BRANCH = 100;

const REVIEWERS_PER_REQUEST = 20;

const BRANCHES_PER_CALL = 50;

const GH_TIMEOUT_MS = 30_000;

const REQUEST_FIELDS = `fragment Request on PullRequest {
  number url state mergedAt isDraft reviewDecision
  reviewRequests(first: ${REVIEWERS_PER_REQUEST}) {
    pageInfo { hasNextPage }
    nodes { requestedReviewer { __typename ... on User { login } ... on Team { combinedSlug } } }
  }
  headRefName headRefOid baseRefName
  headRepository { name } headRepositoryOwner { login }
  author { __typename login }
  title
}`;

const aliasOf = (index: number): string => `b${index}`;

const variableOf = (index: number): string => `$${aliasOf(index)}`;

const branchQuery = (count: number): string => {
  const indexes = Array.from({ length: count }, (_, index) => index);
  const variables = indexes.map((index) => `${variableOf(index)}: String!`);
  const reads = indexes.map(
    (index) =>
      `${aliasOf(index)}: pullRequests(headRefName: ${variableOf(index)}, states: [OPEN, CLOSED, MERGED], first: ${REQUESTS_PER_BRANCH}) { pageInfo { hasNextPage } nodes { ...Request } }`,
  );
  return `query($owner: String!, $name: String!, ${variables.join(", ")}) {
  repository(owner: $owner, name: $name) {
    ${reads.join("\n    ")}
  }
}
${REQUEST_FIELDS}`;
};

const chunksOf = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

const NON_INTERACTIVE = { GH_PROMPT_DISABLED: "1", NO_COLOR: "1" };

const OFFLINE_PHRASES = ["error connecting to"];

const NOT_SIGNED_IN = 4;

const DECISIONS = {
  APPROVED: "approved",
  CHANGES_REQUESTED: "changes-requested",
  REVIEW_REQUIRED: "review-required",
} as const satisfies Record<string, ReviewDecision>;

const STATES = {
  OPEN: "open",
  CLOSED: "closed",
  MERGED: "merged",
} as const;

const urlSchema = z.string().regex(/^https:\/\/github\.com\/[^\s"'<>]+$/);

const createdUrlSchema = z
  .string()
  .regex(
    /^https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/pull\/[1-9][0-9]*$/,
  )
  .transform((url) => {
    const [, , , owner, repo, , number] = url.split("/");
    return { url, ownerRepo: `${owner}/${repo}`, number: Number(number) };
  });

const sameRepository = (ownerRepo: string, origin: GitOrigin): boolean =>
  ownerRepo.toLowerCase() === origin.ownerRepo.toLowerCase();

const commitSchema = z.string().regex(/^[0-9a-f]{40}$/);

const branchSchema = z
  .string()
  .regex(
    /^(?!@$)(?!\/)(?!.*\/$)(?!.*\/\/)(?!.*\.$)(?!(?:.*\/)?\.)(?!.*\.lock(?:\/|$))(?!.*\.\.)(?!.*@\{)[^\p{Cc}\s~^:?*[\\]+$/u,
  );

const loginSchema = z
  .string()
  .regex(/^(?:(?:app\/)?[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})|app\/)$/)
  .transform((login) => (login === "app/" ? "ghost" : login));

const viewerSchema = z.object({
  login: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/),
});

const reviewerSchema = z.union([
  z.object({ __typename: z.literal("User"), login: z.string() }),
  z.object({ __typename: z.literal("Team"), combinedSlug: z.string() }),
  z.object({ __typename: z.enum(["Bot", "Mannequin"]) }).transform(() => null),
  z.null(),
]);

const authorSchema = z
  .object({ __typename: z.string(), login: z.string() })
  .nullable()
  .transform((author) => {
    if (author === null) {
      return "ghost";
    }
    return author.__typename === "Bot" ? `app/${author.login}` : author.login;
  })
  .pipe(loginSchema);

const morePages = z.object({ hasNextPage: z.literal(false) });

const requestSchema = z.object({
  number: z.number().int().positive(),
  url: urlSchema,
  state: z.enum(["OPEN", "CLOSED", "MERGED"]),
  mergedAt: z.string().nullable(),
  isDraft: z.boolean(),
  reviewDecision: z
    .enum(["APPROVED", "CHANGES_REQUESTED", "REVIEW_REQUIRED"])
    .nullable(),
  reviewRequests: z.object({
    pageInfo: morePages,
    nodes: z.array(z.object({ requestedReviewer: reviewerSchema })),
  }),
  headRefName: branchSchema,
  headRefOid: commitSchema,
  baseRefName: branchSchema,
  headRepository: z.object({ name: z.string() }).nullable(),
  headRepositoryOwner: z.object({ login: z.string() }).nullable(),
  author: authorSchema,
  title: z.string(),
});

const branchReadSchema = z.object({
  pageInfo: morePages,
  nodes: z.array(requestSchema),
});

const documentSchema = z.object({
  data: z.object({
    repository: z.record(z.string(), branchReadSchema),
  }),
});

export class GhCliAdapter implements HarnessReviewPort {
  private readonly run: ProcessRunner;

  constructor(deps?: { run?: RunFn }) {
    this.run = deps?.run ? createProcessRunner(deps.run) : runProcess;
  }

  async readReviews(
    origin: GitOrigin,
    branches: readonly string[],
  ): Promise<HarnessReviewRead> {
    if (origin.host !== "github.com") {
      return { outcome: "unavailable", reason: "no-gh" };
    }
    const asked = [...new Set(branches)];
    const reads = await Promise.all(
      chunksOf(asked, BRANCHES_PER_CALL).map((chunk) =>
        this.readBranches(origin, chunk),
      ),
    );
    const unavailable = reads.find((read) => read.outcome === "unavailable");
    if (unavailable !== undefined) {
      return unavailable;
    }
    const requests: ReviewRequest[] = [];
    for (const read of reads) {
      if (read.outcome !== "read") {
        return { outcome: "failed" };
      }
      requests.push(...read.requests);
    }
    return { outcome: "read", requests };
  }

  private async readBranches(
    origin: GitOrigin,
    branches: string[],
  ): Promise<HarnessReviewRead> {
    const [owner, name, ...rest] = origin.ownerRepo.split("/");
    if (owner === undefined || name === undefined || rest.length > 0) {
      return { outcome: "failed" };
    }
    const listed = await this.run(
      "gh",
      [
        "api",
        "graphql",
        "-f",
        `query=${branchQuery(branches.length)}`,
        "-f",
        `owner=${owner}`,
        "-f",
        `name=${name}`,
        ...branches.flatMap((branch, index) => [
          "-f",
          `${aliasOf(index)}=${branch}`,
        ]),
      ],
      {
        env: { ...process.env, ...NON_INTERACTIVE },
        timeout: GH_TIMEOUT_MS,
      },
    );
    if (!listed.ok) {
      if (!noAnswerPossible(listed)) {
        return { outcome: "failed" };
      }
      return {
        outcome: "unavailable",
        reason: listed.failure === "missing" ? "no-gh" : "no-answer",
      };
    }

    const document = documentSchema.safeParse(parseJson(listed.stdout));
    if (!document.success) {
      return { outcome: "failed" };
    }
    const answered = document.data.data.repository;
    const requests: ReviewRequest[] = [];
    for (const index of branches.keys()) {
      const read = answered[aliasOf(index)];
      if (read === undefined) {
        return { outcome: "failed" };
      }
      requests.push(...read.nodes.map(toReviewRequest));
    }
    return { outcome: "read", requests };
  }

  async readViewer(origin: GitOrigin): Promise<ViewerRead> {
    if (origin.host !== "github.com") {
      return { outcome: "unavailable" };
    }
    const read = await this.run(
      "gh",
      ["api", "--hostname", "github.com", "user", "--jq", "{login}"],
      {
        env: { ...process.env, ...NON_INTERACTIVE },
        timeout: GH_TIMEOUT_MS,
      },
    );
    if (!read.ok) {
      return { outcome: noAnswerPossible(read) ? "unavailable" : "failed" };
    }
    const viewer = viewerSchema.safeParse(parseJson(read.stdout));
    return viewer.success
      ? { outcome: "read", login: viewer.data.login }
      : { outcome: "failed" };
  }

  async createRequest(
    origin: GitOrigin,
    request: NewReviewRequest,
  ): Promise<ReviewCreateOutcome> {
    const written = await this.invoke(origin, [
      "pr",
      "create",
      "--repo",
      origin.ownerRepo,
      "--head",
      request.head,
      "--base",
      request.base,
      "--title",
      request.title,
      "--body",
      request.body,
    ]);
    if (!written.ok) {
      return written;
    }
    const created = createdUrlSchema.safeParse(written.stdout.trim());
    if (!created.success || !sameRepository(created.data.ownerRepo, origin)) {
      return { ok: false, error: "failed" };
    }
    return { ok: true, number: created.data.number, url: created.data.url };
  }

  async reopenRequest(
    origin: GitOrigin,
    number: number,
  ): Promise<ReviewWriteOutcome> {
    return await this.write(origin, [
      "pr",
      "reopen",
      String(number),
      "--repo",
      origin.ownerRepo,
    ]);
  }

  async closeRequest(
    origin: GitOrigin,
    number: number,
  ): Promise<ReviewWriteOutcome> {
    return await this.write(origin, [
      "pr",
      "close",
      String(number),
      "--repo",
      origin.ownerRepo,
    ]);
  }

  async editRequest(
    origin: GitOrigin,
    number: number,
    edit: { title: string },
  ): Promise<ReviewWriteOutcome> {
    return await this.write(origin, [
      "pr",
      "edit",
      String(number),
      "--repo",
      origin.ownerRepo,
      "--title",
      edit.title,
    ]);
  }

  private async write(
    origin: GitOrigin,
    args: string[],
  ): Promise<ReviewWriteOutcome> {
    const written = await this.invoke(origin, args);
    return written.ok ? { ok: true } : written;
  }

  private async invoke(
    origin: GitOrigin,
    args: string[],
  ): Promise<{ ok: true; stdout: string } | ReviewFailure> {
    if (origin.host !== "github.com") {
      return { ok: false, error: "unavailable" };
    }
    const outcome = await this.run("gh", args, {
      env: { ...process.env, ...NON_INTERACTIVE },
      timeout: GH_TIMEOUT_MS,
    });
    if (outcome.ok) {
      return { ok: true, stdout: outcome.stdout };
    }
    return {
      ok: false,
      error: noAnswerPossible(outcome) ? "unavailable" : "failed",
    };
  }
}

function toReviewRequest(row: z.infer<typeof requestSchema>): ReviewRequest {
  return {
    number: row.number,
    url: row.url,
    state: row.mergedAt !== null ? "merged" : STATES[row.state],
    draft: row.isDraft,
    decision:
      row.reviewDecision === null ? null : DECISIONS[row.reviewDecision],
    reviewers: row.reviewRequests.nodes.flatMap(({ requestedReviewer }) =>
      requestedReviewer === null ? [] : [toReviewer(requestedReviewer)],
    ),
    headOwner: row.headRepositoryOwner?.login ?? null,
    headRepo: row.headRepository?.name ?? null,
    headBranch: row.headRefName,
    headCommit: row.headRefOid,
    baseBranch: row.baseRefName,
    author: row.author,
    title: row.title,
  };
}

function toReviewer(
  requested: NonNullable<z.output<typeof reviewerSchema>>,
): RequestedReviewer {
  return requested.__typename === "User"
    ? { kind: "user", login: requested.login }
    : { kind: "team", slug: requested.combinedSlug };
}

function parseJson(stdout: string): unknown {
  try {
    return JSON.parse(stdout);
  } catch {
    return undefined;
  }
}

function noAnswerPossible(failure: ProcessFailure): boolean {
  if (failure.failure !== "failed") {
    return true;
  }
  if (failure.exitCode === NOT_SIGNED_IN) {
    return true;
  }
  const haystack = normalizeCommandOutput(failure.stderr);
  return OFFLINE_PHRASES.some((phrase) => haystack.includes(phrase));
}
