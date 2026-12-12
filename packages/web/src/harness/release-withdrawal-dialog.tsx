import type { ReleaseWithdrawalEffect } from "@maestro/core";
import { WITHDRAW_FROM_RELEASE } from "../ui/control-labels";
import type { NoticeContent } from "../ui/notice";
import {
  listReleaseWithdrawalChanges,
  RELEASE_WITHDRAWAL_CHECKING,
  releaseWithdrawalChanges,
  releaseWithdrawalStays,
  releaseWithdrawalTitle,
} from "./dialog-copy";
import { HarnessConfirmation } from "./harness-confirmation";
import type { ReleaseWithdrawalTarget } from "./harness-dialogs";
import { rowWords } from "./item-words";

/** The confirmation's own read: ready, or why it refused. */
export type ReleaseWithdrawalCheck =
  | { kind: "checking" }
  | { kind: "read"; effect: ReleaseWithdrawalEffect; ownChange: boolean | null }
  | { kind: "refused"; notice: NoticeContent };

const changesOf = (
  { type, name, previousName, mergedRequest }: ReleaseWithdrawalTarget,
  effect: ReleaseWithdrawalEffect,
) => {
  if (type !== "categories") {
    return releaseWithdrawalChanges(name, effect, previousName);
  }
  return effect === "renames-back"
    ? null
    : listReleaseWithdrawalChanges(effect, mergedRequest);
};

// The confirmation a withdrawal from release takes before Maestro pushes to
// GitHub (#1729). Presentational — the host owns the read and the mutation.
export function ReleaseWithdrawalDialog({
  target,
  check,
  onClose,
  onConfirm,
  withdrawing,
  withdrawError,
}: {
  target: ReleaseWithdrawalTarget;
  check: ReleaseWithdrawalCheck;
  onClose: () => void;
  onConfirm: () => void;
  withdrawing: boolean;
  withdrawError: NoticeContent | null;
}) {
  const { type, name, path, change } = target;
  return (
    <HarnessConfirmation
      type={type}
      name={name}
      title={releaseWithdrawalTitle(name)}
      action={{
        label: WITHDRAW_FROM_RELEASE,
        verb: "withdrawFromRelease",
        unavailable: check.kind === "refused" ? check.notice.label : null,
        run: onConfirm,
      }}
      running={withdrawing}
      // A refused read is a failure like a refused write: Close, not Cancel.
      failure={
        withdrawError ?? (check.kind === "refused" ? check.notice : null)
      }
      changes={check.kind === "read" ? changesOf(target, check.effect) : null}
      stays={
        type === "categories" ||
        check.kind !== "read" ||
        check.ownChange === null
          ? null
          : releaseWithdrawalStays(type, change, check.ownChange)
      }
      facts={[{ label: rowWords(type).Holder, value: path }]}
      checking={check.kind === "checking" ? RELEASE_WITHDRAWAL_CHECKING : null}
      loadNotice={null}
      onClose={onClose}
    />
  );
}
