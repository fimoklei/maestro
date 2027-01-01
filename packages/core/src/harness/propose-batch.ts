import type { InFlightLocks } from "../deploy/in-flight-locks";
import { isValidSkillSlug } from "../deploy/package-ref";
import type { HarnessFetchGate } from "./harness-fetch-gate";
import { type PrimitiveRef, primitiveKey } from "./harness-primitive";
import type { PrimitiveEntryFs } from "./harness-primitive-dir";
import type { HarnessReviewPort } from "./harness-review-port";
import type { HarnessChange } from "./harness-stages";
import { type PullRequestOutcome, readOriginFacts } from "./proposal-request";
import {
  hashOf,
  type ProposeChangeError,
  type ProposeDeletionError,
  proposeChange,
  proposeDeletion,
} from "./propose-item";
import type { HarnessGitPort, HarnessStateResult } from "./read-harness-state";
import {
  type PullRequestsBefore,
  pullRequestsBefore,
  type RestartReport,
  reportFromHarness,
} from "./restart-report";

type Deletion = PrimitiveRef & { change: "deletion"; seenRemoteTree: string };

export type BatchRequest =
  (PrimitiveRef & { change: Exclude<HarnessChange, "deletion"> }) | Deletion;

const isDeletion = (item: BatchRequest): item is Deletion =>
  item.change === "deletion";

export type BatchItemError =
  "invalid-skill" | ProposeChangeError | ProposeDeletionError;

export type BatchProposal = PrimitiveRef & {
  branch: string;
  compareUrl: string;
  pullRequest: PullRequestOutcome;
};

export type BatchItemOutcome =
  | ({ ok: true } & BatchProposal)
  | (PrimitiveRef & { ok: false; error: BatchItemError });

export type BatchReport = {
  proposed: BatchProposal[];
  failed: { error: BatchItemError; items: PrimitiveRef[] }[];
  gh: "available" | "absent";
};

export type RunEnd =
  { outcome: "reported"; report: BatchReport } | { outcome: "failed" };

export type RunProgress = {
  items: BatchRequest[];
  outcomes: BatchItemOutcome[];
  running: PrimitiveRef | null;
  before: PullRequestsBefore;
  end: RunEnd | null;
};

export type ProposeBatchError =
  | "not-configured"
  | "no-usable-origin"
  | "no-answer"
  | "confirmation-stale"
  | "promote-in-progress"
  | "git-identity-missing";

export type ProposeBatchStart =
  ({ ok: true } & RunningProposeRun) | { ok: false; error: ProposeBatchError };

export type RunningProposeRun = { runId: string; progress: RunProgress };

const FINISHED_RUN_KEPT_MS = 10 * 60_000;

type Run = RunProgress & { endedAt: number | null };

const progressOf = (run: Run): RunProgress => ({
  items: run.items,
  outcomes: [...run.outcomes],
  running: run.running,
  before: run.before,
  end: run.end,
});

export class ProposeBatch {
  private readonly deps: {
    resolveRoot: () => Promise<string | undefined>;
    fs: PrimitiveEntryFs;
    git: HarnessGitPort;
    fetchGate: Pick<HarnessFetchGate, "fetchFresh" | "invalidate">;
    locks: InFlightLocks;
    review: HarnessReviewPort;
    harness: {
      execute: () => Promise<HarnessStateResult>;
      refresh: () => Promise<HarnessStateResult>;
    };
    now: () => Date;
    dropOutdated: () => void;
  };

  private readonly runs = new Map<string, Run>();

  constructor(deps: ProposeBatch["deps"]) {
    this.deps = deps;
  }

  async start(items: readonly BatchRequest[]): Promise<ProposeBatchStart> {
    const root = await this.deps.resolveRoot();
    if (root === undefined) {
      return { ok: false, error: "not-configured" };
    }
    return new Promise<ProposeBatchStart>((answer, fail) => {
      const accept = (run: Run) => {
        const runId = crypto.randomUUID();
        this.runs.set(runId, run);
        answer({ ok: true, runId, progress: progressOf(run) });
      };
      this.deps.locks
        .run(root, async () => {
          const refusal = await this.refusal(root, items);
          if (refusal !== null) {
            answer({ ok: false, error: refusal });
            return;
          }
          await this.propose(root, items, accept);
        })
        .then((locked) => {
          if (!locked.ok) answer({ ok: false, error: "promote-in-progress" });
        }, fail)
        .finally(() => this.deps.dropOutdated());
    });
  }

  read(runId: string): RunProgress | "no-such-run" {
    this.dropFinished();
    const run = this.runs.get(runId);
    return run === undefined ? "no-such-run" : progressOf(run);
  }

  running(): RunningProposeRun | null {
    for (const [runId, run] of this.runs) {
      if (run.endedAt === null) return { runId, progress: progressOf(run) };
    }
    return null;
  }

  async restartReport(
    selected: readonly PrimitiveRef[],
    before: PullRequestsBefore,
  ): Promise<RestartReport> {
    const read = await this.deps.harness.refresh();
    return read.ok
      ? reportFromHarness(selected, before, read.state)
      : { outcome: "github-unread" };
  }

  private dropFinished() {
    const now = this.deps.now().getTime();
    for (const [runId, run] of this.runs) {
      if (run.endedAt !== null && now - run.endedAt > FINISHED_RUN_KEPT_MS) {
        this.runs.delete(runId);
      }
    }
  }

  private async refusal(
    root: string,
    items: readonly BatchRequest[],
  ): Promise<ProposeBatchError | null> {
    if ((await this.deps.git.readCommitIdentity(root)) === "missing") {
      return "git-identity-missing";
    }
    const facts = await readOriginFacts(this.deps.git, root);
    if (!facts.ok && facts.error === "no-usable-origin") {
      return facts.error;
    }
    return await this.deletionsRefusal(root, items);
  }

  private async propose(
    root: string,
    items: readonly BatchRequest[],
    accept: (run: Run) => void,
  ) {
    const queue = distinct(items);
    const read = await this.deps.harness.execute().catch(() => null);
    const run: Run = {
      items: queue,
      outcomes: [],
      running: null,
      before: pullRequestsBefore(
        queue.map(({ type, name }) => ({ type, name })),
        read?.ok === true ? read.state : null,
      ),
      end: null,
      endedAt: null,
    };
    accept(run);
    try {
      for (const item of queue) {
        run.running = { type: item.type, name: item.name };
        run.outcomes.push(await this.proposeOne(root, item));
      }
      run.end = { outcome: "reported", report: reportOf(run.outcomes) };
    } catch {
      run.end = { outcome: "failed" };
    }
    run.running = null;
    run.endedAt = this.deps.now().getTime();
  }

  private async deletionsRefusal(
    root: string,
    items: readonly BatchRequest[],
  ): Promise<"no-answer" | "confirmation-stale" | null> {
    const deletions = items.filter(isDeletion);
    if (deletions.length === 0) {
      return null;
    }
    const fetched = await this.deps.fetchGate.fetchFresh(root);
    if (fetched !== "fetched") {
      return "no-answer";
    }
    const facts = await readOriginFacts(this.deps.git, root);
    if (!facts.ok || facts.head === null) {
      return "no-answer";
    }
    const remote = await this.deps.git.readPrimitives(root, facts.head);
    if (remote === null) {
      return "no-answer";
    }
    const moved = deletions.some(
      (ref) => (hashOf(remote, ref) ?? undefined) !== ref.seenRemoteTree,
    );
    return moved ? "confirmation-stale" : null;
  }

  private async proposeOne(
    root: string,
    item: BatchRequest,
  ): Promise<BatchItemOutcome> {
    // Only type and name leave here: the outcome never echoes a tree.
    const ref: PrimitiveRef = { type: item.type, name: item.name };
    if (!isValidSkillSlug(ref.name)) {
      return { ...ref, ok: false, error: "invalid-skill" };
    }
    const result = isDeletion(item)
      ? await proposeDeletion(this.deps, root, ref, item.seenRemoteTree)
      : await proposeChange(this.deps, root, ref);
    return result.ok
      ? {
          ...ref,
          ok: true,
          branch: result.branch,
          compareUrl: result.pullRequestUrl,
          pullRequest: result.pullRequest,
        }
      : { ...ref, ok: false, error: result.error };
  }
}

// A repeated item would only push its own branch again.
const distinct = <T extends PrimitiveRef>(items: readonly T[]): T[] => {
  const seen = new Set<string>();
  return items.filter((ref) => {
    const key = primitiveKey(ref);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const reportOf = (outcomes: readonly BatchItemOutcome[]): BatchReport => {
  const proposed: BatchProposal[] = [];
  const failed: BatchReport["failed"] = [];
  for (const outcome of outcomes) {
    if (outcome.ok) {
      const { ok: _ok, ...proposal } = outcome;
      proposed.push(proposal);
      continue;
    }
    const ref = { type: outcome.type, name: outcome.name };
    const line = failed.find((each) => each.error === outcome.error);
    if (line === undefined) {
      failed.push({ error: outcome.error, items: [ref] });
    } else {
      line.items.push(ref);
    }
  }
  const absent = proposed.some(
    ({ pullRequest }) =>
      pullRequest.state === "missing" && pullRequest.gh === "absent",
  );
  return { proposed, failed, gh: absent ? "absent" : "available" };
};
