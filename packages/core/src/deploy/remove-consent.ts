import type { DeployTarget } from "./deploy-skill";
import type { RemoveCheck } from "./remove-check";
import { ConsentSigner } from "./signed-consent";

function canonicalCheck(check: RemoveCheck): string[] {
  const kept = (check.keptUnverified ?? [])
    .map((copy) => `kept:${copy.name}:${[...copy.folders].sort().join(",")}`)
    .sort();
  return check.scope === "repo"
    ? [`repo:${check.warning ?? "none"}`, ...kept]
    : [
        ...check.tools
          .map((row) => `${row.tool}:${row.detected}:${row.warning ?? "none"}`)
          .sort(),
        ...kept,
      ];
}

export type RemoveScope = {
  target: DeployTarget;
  name: string;
};

export class RemoveConsentIssuer {
  private readonly signer = new ConsentSigner();

  receipt(
    scope: RemoveScope,
    check: RemoveCheck,
    content: string | null,
  ): string {
    return this.signer.sign({
      kind: "receipt",
      ...this.canonicalScope(scope),
      check: canonicalCheck(check),
      content,
    });
  }

  accepts(
    scope: RemoveScope,
    check: RemoveCheck,
    content: string | null,
    receipt: string | undefined,
  ): boolean {
    return (
      receipt !== undefined &&
      this.signer.matches(this.receipt(scope, check, content), receipt)
    );
  }

  private canonicalScope(scope: RemoveScope) {
    return {
      target:
        scope.target.kind === "repo"
          ? { kind: "repo", repoPath: scope.target.repoPath }
          : { kind: "global" },
      name: scope.name,
    };
  }
}
