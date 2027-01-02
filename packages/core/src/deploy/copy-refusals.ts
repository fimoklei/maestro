import type { SelectionError } from "./apply-selection";
import type {
  DeploySkillError,
  DeploySkillResult,
  LinkedDestination,
} from "./deploy-skill";
import {
  copiesOf,
  handMadeIn,
  type LocalCopyCheck,
  type LocalCopyGuard,
  type LocalCopyScope,
  linkedIn,
} from "./local-copy-guard";

export const INSTALL_ERRORS: Record<SelectionError, DeploySkillError | null> = {
  "manifest-not-recognised": "manifest-not-recognised",
  "manifest-legacy-entry": "manifest-legacy-entry",
  "destination-symlinked": "destination-symlinked",
  "hand-made-skill-folder": null,
  "deployment-receipt-refused": "deployment-receipt-refused",
  "apply-incomplete": "deploy-incomplete",
  "apply-timed-out": "deploy-timed-out",
  "apply-failed": null,
};

export function linkedRefusal(linked: LinkedDestination): DeploySkillResult {
  return { ok: false, error: "destination-symlinked", linked };
}

export function handMadeRefusal(
  handMade: readonly string[],
): DeploySkillResult {
  return { ok: false, error: "hand-made-skill-folder", handMade };
}

export function ownCopyRefusal(
  guard: Pick<LocalCopyGuard, "admits">,
  scope: LocalCopyScope,
  check: LocalCopyCheck,
  deployed: readonly string[],
  name: string,
): DeploySkillResult | null {
  const own = guard.admits(scope, copiesOf(check, [name]));
  const linked = linkedIn(own);
  if (linked) {
    return linkedRefusal(linked);
  }
  if (deployed.includes(name) || handMadeIn(own) === undefined) {
    return null;
  }
  const met = handMadeIn(
    guard.admits(scope, copiesOf(check, [...deployed, name])),
  );
  return met === undefined ? null : handMadeRefusal(met);
}
