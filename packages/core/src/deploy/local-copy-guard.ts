import type { LockfileReading } from "../lockfile/lockfile";
import type { ConsentedCopy } from "./copy-set-aside";
import type { LinkedDestination } from "./deploy-ports";
import type {
  DeployedContentPort,
  DeployedContentState,
  DeployTarget,
} from "./deploy-skill";
import type { SupportedTool } from "./deploy-tools";
import { ConsentSigner } from "./signed-consent";

export type CopyVerdict =
  | "clean"
  | "local-edits"
  | "unverified"
  | "hand-made"
  | "unreadable"
  | "lockfile-malformed";

const VERDICTS: Record<DeployedContentState, CopyVerdict> = {
  "not-deployed": "clean",
  clean: "clean",
  diverged: "local-edits",
  unverifiable: "unverified",
  "hand-made": "hand-made",
  unreadable: "unreadable",
  "lockfile-malformed": "lockfile-malformed",
};

const BLOCKING: readonly Exclude<CopyVerdict, "clean" | "hand-made">[] = [
  "unreadable",
  "lockfile-malformed",
  "local-edits",
  "unverified",
];

const CONSENTABLE = new Set<CopyVerdict>(["local-edits", "unverified"]);

export type CopyFinding = {
  name: string;
  tool: SupportedTool | null;
  deployRoot?: string;
  verdict: CopyVerdict;
  linked: LinkedDestination | null;
  handMade: readonly string[];
};

type LocalCopyWrite = "deploy" | "remove" | "update";

export type LocalCopyScope = {
  write: LocalCopyWrite;
  target: DeployTarget;
};

export type LocalCopyCheck = {
  findings: readonly CopyFinding[];
  digest: string | null;
};

export type CopyBlock = Exclude<CopyVerdict, "clean"> | "linked";

export type LocalCopyDecision =
  | { ok: true }
  | {
      ok: false;
      blocked: Exclude<CopyVerdict, "clean" | "hand-made">;
      check: LocalCopyCheck;
      receipt: string | null;
    }
  | {
      ok: false;
      blocked: "linked";
      linked: LinkedDestination;
      check: LocalCopyCheck;
      receipt: null;
    }
  | {
      ok: false;
      blocked: "hand-made";
      handMade: readonly string[];
      check: LocalCopyCheck;
      receipt: null;
    };

export function worstVerdict(
  findings: readonly CopyFinding[],
): Exclude<CopyVerdict, "clean" | "hand-made"> | undefined {
  return BLOCKING.find((verdict) =>
    findings.some((finding) => finding.verdict === verdict),
  );
}

export function linkedIn(
  decision: LocalCopyDecision,
): LinkedDestination | undefined {
  return !decision.ok && decision.blocked === "linked"
    ? decision.linked
    : undefined;
}

export function linkedField(decision: LocalCopyDecision): {
  linked?: LinkedDestination;
} {
  const linked = linkedIn(decision);
  return linked === undefined ? {} : { linked };
}

export function handMadeIn(
  decision: LocalCopyDecision,
): readonly string[] | undefined {
  return !decision.ok && decision.blocked === "hand-made"
    ? decision.handMade
    : undefined;
}

export function handMadeField(decision: LocalCopyDecision): {
  handMade?: readonly string[];
} {
  const handMade = handMadeIn(decision);
  return handMade === undefined ? {} : { handMade };
}

export async function handMadeMet(
  guard: Pick<LocalCopyGuard, "check" | "admits">,
  input: LocalCopyScope & {
    names: readonly string[];
    tools?: readonly SupportedTool[];
    setAsideFolders?: readonly string[];
  },
): Promise<readonly string[] | undefined> {
  if (input.names.length === 0) {
    return undefined;
  }
  return handMadeIn(guard.admits(input, await guard.check(input)));
}

export async function linkedMet(
  guard: Pick<LocalCopyGuard, "check" | "admits">,
  input: LocalCopyScope & {
    names: readonly string[];
    tools?: readonly SupportedTool[];
  },
): Promise<{ linked?: LinkedDestination }> {
  return await guard
    .check(input)
    .then((check) => linkedField(guard.admits(input, check)))
    .catch(() => ({}));
}

export function copiesOf(
  check: LocalCopyCheck,
  names: readonly string[],
): LocalCopyCheck {
  return {
    findings: check.findings.filter((f) => names.includes(f.name)),
    digest: check.digest,
  };
}

function linkedAmong(
  findings: readonly CopyFinding[],
): LinkedDestination | undefined {
  const linked = findings.flatMap((f) => (f.linked === null ? [] : [f.linked]));
  return linked.find((l) => l.kind === "tool-folder") ?? linked[0];
}

export function consentedCopies(
  findings: readonly CopyFinding[],
): ConsentedCopy[] {
  return findings
    .filter((f) => CONSENTABLE.has(f.verdict) && f.deployRoot === undefined)
    .map((f) => ({ name: f.name, tool: f.tool }));
}

export function copyKeys(check: LocalCopyCheck): string[] {
  return check.findings.map(copyKey).sort();
}

export const copyKey = (finding: CopyFinding): string =>
  `${finding.name}:${finding.tool ?? ""}${finding.deployRoot === undefined ? "" : `@${finding.deployRoot}`}:${finding.verdict}`;

type CopyScope = { tool: SupportedTool | null; deployRoot?: string };

const scopeArgs = (scope: CopyScope) => ({
  ...(scope.tool === null ? {} : { tools: [scope.tool] }),
  ...(scope.deployRoot === undefined ? {} : { deployRoot: scope.deployRoot }),
});

export class LocalCopyGuard {
  private readonly deps: {
    content: Pick<
      DeployedContentPort,
      | "readLockfile"
      | "classify"
      | "contentDigest"
      | "linkedDestination"
      | "handMadeFolders"
    >;
  };
  private readonly signer = new ConsentSigner();

  constructor(deps: LocalCopyGuard["deps"]) {
    this.deps = deps;
  }

  async check(
    input: LocalCopyScope & {
      names: readonly string[];
      tools?: readonly SupportedTool[];
      formerClaudeRoots?: readonly string[];
      release?: string;
      setAsideFolders?: readonly string[];
    },
  ): Promise<LocalCopyCheck> {
    const setAside = new Set(input.setAsideFolders ?? []);
    const scopes: CopyScope[] = [
      ...(input.tools
        ? input.tools.map((tool) => ({ tool }))
        : [{ tool: null }]),
      ...(input.formerClaudeRoots ?? []).map((deployRoot) => ({
        tool: "claude" as const,
        deployRoot,
      })),
    ];
    const lockfile = await this.deps.content.readLockfile(input.target);
    const checked = await Promise.all(
      input.names.flatMap((name) =>
        scopes.map(async (scope) => {
          const classified = await this.classify(input, lockfile, name, scope);
          const linked = await this.deps.content.linkedDestination({
            target: input.target,
            name,
            ...scopeArgs(scope),
          });
          const unrecorded =
            classified === "hand-made" && scope.deployRoot === undefined
              ? await this.deps.content
                  .handMadeFolders({
                    target: input.target,
                    name,
                    lockfile,
                    ...scopeArgs(scope),
                  })
                  .catch((): string[] => [])
              : [];
          const handMade = unrecorded.filter((f) => !setAside.has(f));
          const verdict: CopyVerdict =
            classified !== "hand-made"
              ? classified
              : scope.deployRoot !== undefined
                ? "unverified"
                : unrecorded.length === 0
                  ? "unreadable"
                  : handMade.length === 0
                    ? "unverified"
                    : "hand-made";
          const finding: CopyFinding = {
            name,
            tool: scope.tool,
            ...(scope.deployRoot === undefined
              ? {}
              : { deployRoot: scope.deployRoot }),
            verdict,
            linked,
            handMade,
          };
          const bytes = CONSENTABLE.has(verdict)
            ? `${copyKey(finding)}:${await this.digest(input, name, scope)}`
            : null;
          return { finding, bytes };
        }),
      ),
    );
    const bytes = checked.flatMap((c) => (c.bytes === null ? [] : [c.bytes]));
    return {
      findings: checked.map((c) => c.finding),
      digest: bytes.length === 0 ? null : bytes.sort().join("\n"),
    };
  }

  admits(
    scope: LocalCopyScope,
    check: LocalCopyCheck,
    receipt?: string,
  ): LocalCopyDecision {
    const linked = linkedAmong(check.findings);
    if (linked !== undefined) {
      return { ok: false, blocked: "linked", linked, check, receipt: null };
    }
    const handMade = [
      ...new Set(check.findings.flatMap((f) => f.handMade)),
    ].sort();
    if (handMade.length > 0) {
      return {
        ok: false,
        blocked: "hand-made",
        handMade,
        check,
        receipt: null,
      };
    }
    const blocked = worstVerdict(check.findings);
    if (blocked === undefined) {
      return { ok: true };
    }
    if (!CONSENTABLE.has(blocked)) {
      return { ok: false, blocked, check, receipt: null };
    }
    const expected = this.receipt(scope, check);
    return this.signer.matches(expected, receipt)
      ? { ok: true }
      : { ok: false, blocked, check, receipt: expected };
  }

  receipt(scope: LocalCopyScope, check: LocalCopyCheck): string {
    return this.signer.sign({
      kind: "local-copy",
      write: scope.write,
      target:
        scope.target.kind === "repo"
          ? { kind: "repo", repoPath: scope.target.repoPath }
          : { kind: "global" },
      copies: copyKeys(check),
      content: check.digest,
    });
  }

  private async digest(
    input: LocalCopyScope,
    name: string,
    scope: CopyScope,
  ): Promise<string | null> {
    return this.deps.content
      .contentDigest({
        target: input.target,
        name,
        ...scopeArgs(scope),
      })
      .catch(() => null);
  }

  private async classify(
    input: LocalCopyScope & { release?: string },
    lockfile: LockfileReading,
    name: string,
    scope: CopyScope,
  ): Promise<CopyVerdict> {
    try {
      return VERDICTS[
        await this.deps.content.classify({
          target: input.target,
          name,
          lockfile,
          ...scopeArgs(scope),
          ...(input.release === undefined ? {} : { release: input.release }),
        })
      ];
    } catch {
      return "unreadable";
    }
  }
}
