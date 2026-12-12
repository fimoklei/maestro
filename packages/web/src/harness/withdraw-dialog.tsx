import type { HarnessStageRow, ReplaceEffect } from "@maestro/core";
import { BRANCH_FACT } from "../ui/band-copy";
import { WITHDRAW_PROPOSAL } from "../ui/control-labels";
import type { NoticeContent } from "../ui/notice";
import {
  listWithdrawBody,
  PULL_REQUEST_FACT,
  unproposedNotice,
  WITHDRAW_CHECK_FAILED_NOTICE,
  WITHDRAW_CHECKING,
  withdrawBody,
  withdrawTitle,
} from "./dialog-copy";
import { HarnessConfirmation } from "./harness-confirmation";

/** The confirmation's own read: the files only the clone holds, and what the withdrawal does to the item. */
export type WithdrawCheck =
  | { kind: "checking" }
  | {
      kind: "read";
      files: readonly string[];
      effect: ReplaceEffect | null;
    }
  | { kind: "failed" };

const NO_BODY = { changes: null, stays: null } as const;

// The confirmation a withdrawal takes before the clone, the pull request, if
// one is open, and the branch change (#1638). Presentational — the host owns the reads and the
// mutation.
export function WithdrawDialog({
  type,
  name,
  branch,
  number,
  check,
  onClose,
  onConfirm,
  withdrawing,
  withdrawError,
}: {
  type: HarnessStageRow["type"];
  name: string;
  branch: string;
  // Null where no request is open: there is nothing to close.
  number: number | null;
  check: WithdrawCheck;
  onClose: () => void;
  onConfirm: () => void;
  withdrawing: boolean;
  withdrawError: NoticeContent | null;
}) {
  const failed = check.kind === "failed";
  return (
    <HarnessConfirmation
      type={type}
      name={name}
      title={withdrawTitle(name)}
      action={{
        label: WITHDRAW_PROPOSAL,
        verb: "withdraw",
        unavailable: failed ? WITHDRAW_CHECK_FAILED_NOTICE.label : null,
        run: onConfirm,
      }}
      running={withdrawing}
      failure={withdrawError ?? (failed ? WITHDRAW_CHECK_FAILED_NOTICE : null)}
      {...(type === "categories"
        ? { changes: listWithdrawBody(number), stays: null }
        : check.kind === "read" && check.effect !== null
          ? withdrawBody(type, check.effect, number !== null)
          : NO_BODY)}
      facts={[
        { label: BRANCH_FACT, value: branch },
        ...(number === null
          ? []
          : [{ label: PULL_REQUEST_FACT, value: `#${number}` }]),
      ]}
      checking={check.kind === "checking" ? WITHDRAW_CHECKING : null}
      loadNotice={check.kind === "read" ? unproposedNotice(check.files) : null}
      onClose={onClose}
    />
  );
}
