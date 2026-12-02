import type { ConsentedCopy } from "./copy-set-aside";
import type { SupportedTool } from "./deploy-tools";
import {
  consentedCopies,
  type LocalCopyCheck,
  type LocalCopyDecision,
  type LocalCopyGuard,
  type LocalCopyScope,
} from "./local-copy-guard";

export type SelectionChange = LocalCopyScope & {
  current: readonly string[];
  desired: readonly string[];
  release: string;
  tools?: readonly SupportedTool[];
  setAsideFolders?: readonly string[];
};

export type SelectionWriteDecision =
  | { ok: true; check: LocalCopyCheck; consented: ConsentedCopy[] }
  | {
      ok: false;
      check: LocalCopyCheck;
      refusal: Exclude<LocalCopyDecision, { ok: true }>;
    };

const rewrittenBy = (change: SelectionChange): string[] => [
  ...new Set([...change.current, ...change.desired]),
];

export class SelectionWritePlan {
  private readonly guard: Pick<LocalCopyGuard, "check" | "admits">;

  constructor(guard: Pick<LocalCopyGuard, "check" | "admits">) {
    this.guard = guard;
  }

  copies(change: SelectionChange): Promise<LocalCopyCheck> {
    return this.guard.check({
      write: change.write,
      target: change.target,
      names: rewrittenBy(change),
      release: change.release,
      ...(change.tools === undefined ? {} : { tools: change.tools }),
      ...(change.setAsideFolders === undefined
        ? {}
        : { setAsideFolders: change.setAsideFolders }),
    });
  }

  decide(
    change: SelectionChange,
    check: LocalCopyCheck,
    receipt: string | undefined,
  ): SelectionWriteDecision {
    const decision = this.guard.admits(
      { write: change.write, target: change.target },
      check,
      receipt,
    );
    return decision.ok
      ? { ok: true, check, consented: consentedCopies(check.findings) }
      : { ok: false, check, refusal: decision };
  }

  async read(
    change: SelectionChange,
    receipt: string | undefined,
  ): Promise<SelectionWriteDecision> {
    return this.decide(change, await this.copies(change), receipt);
  }
}
