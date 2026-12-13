import type { ReleaseWithdrawal } from "@maestro/core";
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
  | { kind: "read"; withdrawal: ReleaseWithdrawal }
  | { kind: "refused"; notice: NoticeContent };

const bodyOf = (
  { name, mergedRequest }: ReleaseWithdrawalTarget,
  withdrawal: ReleaseWithdrawal,
) =>
  withdrawal.type === "categories"
    ? {
        changes: listReleaseWithdrawalChanges(withdrawal.effect, mergedRequest),
        stays: null,
      }
    : {
        changes: releaseWithdrawalChanges(name, withdrawal),
        stays: releaseWithdrawalStays(
          withdrawal.type,
          withdrawal.pendingProposal,
        ),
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
  const { type, name, path } = target;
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
      {...(check.kind === "read"
        ? bodyOf(target, check.withdrawal)
        : { changes: null, stays: null })}
      facts={[{ label: rowWords(type).Holder, value: path }]}
      checking={check.kind === "checking" ? RELEASE_WITHDRAWAL_CHECKING : null}
      loadNotice={null}
      onClose={onClose}
    />
  );
}
