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
import type { HarnessGitPort } from "./read-harness-state";

type Deletion = PrimitiveRef & { change: "deletion"; seenRemoteTree: string };

export type BatchRequest =
  | (PrimitiveRef & { change: Exclude<HarnessChange, "deletion"> })
  | Deletion;

const isDeletion = (item: BatchRequest): item is Deletion =>
  item.change === "deletion";

export type BatchItemError =
  | "invalid-skill"
  | ProposeChangeError
  | ProposeDeletionError;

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

export type RunProgress = {
  items: BatchRequest[];
  outcomes: BatchItemOutcome[];
  running: PrimitiveRef | null;
  report: BatchReport | null;
};

export type ProposeBatchError =
  | "not-configured"
  | "no-usable-origin"
  | "no-answer"
  | "confirmation-stale"
  | "promote-in-progress";

export type ProposeBatchStart =
  | { ok: true; runId: string }
  | { ok: false; error: ProposeBatchError };

const FINISHED_RUN_KEPT_MS = 10 * 60_000;

type Run = RunProgress & { endedAt: number | null };

export class ProposeBatch {
  private readonly deps: {
    resolveRoot: () => Promise<string | undefined>;
    fs: PrimitiveEntryFs;
    git: HarnessGitPort;
    fetchGate: Pick<HarnessFetchGate, "fetchFresh" | "invalidate">;
    locks: InFlightLocks;
    review: HarnessReviewPort;
    now: () => Date;
    ended: () => void;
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
        answer({ ok: true, runId });
        return runId;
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
        .finally(() => this.deps.ended());
    });
  }

  read(runId: string): RunProgress | "no-such-run" {
    this.dropFinished();
    const run = this.runs.get(runId);
    if (run === undefined) {
      return "no-such-run";
    }
    return {
      items: run.items,
      outcomes: [...run.outcomes],
      running: run.running,
      report: run.report,
    };
  }

  running(): string | null {
    for (const [runId, run] of this.runs) {
      if (run.endedAt === null) return runId;
    }
    return null;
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
    const facts = await readOriginFacts(this.deps.git, root);
    if (!facts.ok && facts.error === "no-usable-origin") {
      return facts.error;
    }
    return await this.deletionsRefusal(root, items);
  }

  private async propose(
    root: string,
    items: readonly BatchRequest[],
    accept: (run: Run) => string,
  ) {
    const queue = distinct(items);
    const run: Run = {
      items: queue,
      outcomes: [],
      running: null,
      report: null,
      endedAt: null,
    };
    const runId = accept(run);
    try {
      for (const item of queue) {
        run.running = { type: item.type, name: item.name };
        run.outcomes.push(await this.proposeOne(root, item));
      }
      run.running = null;
      run.report = reportOf(run.outcomes);
      run.endedAt = this.deps.now().getTime();
    } catch {
      this.runs.delete(runId);
    }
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
