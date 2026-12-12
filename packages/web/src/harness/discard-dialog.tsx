import type { DiscardEffect, HarnessPrimitiveType } from "@maestro/core";
import { DISCARD_CHANGE } from "../ui/control-labels";
import type { NoticeContent } from "../ui/notice";
import {
  DELETION_CHECKING,
  DISCARD_HINT,
  discardBody,
  discardTitle,
} from "./dialog-copy";
import { HarnessConfirmation } from "./harness-confirmation";
import { ITEM_WORDS } from "./item-words";

export type DiscardCheck =
  | { kind: "checking" }
  | { kind: "read"; effect: DiscardEffect }
  | { kind: "refused"; notice: NoticeContent };

// The confirmation a discard takes before the edited item is replaced
// (#1375). Presentational — the host owns the read and the mutation.
export function DiscardDialog({
  type,
  name,
  path,
  check,
  onClose,
  onConfirm,
  discarding,
  discardError,
}: {
  type: HarnessPrimitiveType;
  name: string;
  path: string;
  check: DiscardCheck;
  onClose: () => void;
  onConfirm: () => void;
  discarding: boolean;
  discardError: NoticeContent | null;
}) {
  return (
    <HarnessConfirmation
      type={type}
      name={name}
      title={discardTitle(name)}
      action={{
        label: DISCARD_CHANGE,
        verb: "discard",
        unavailable: check.kind === "refused" ? check.notice.label : null,
        run: onConfirm,
      }}
      running={discarding}
      failure={discardError ?? (check.kind === "refused" ? check.notice : null)}
      {...(check.kind === "read"
        ? discardBody(type, check.effect)
        : { changes: null, stays: null })}
      facts={[
        // The guarantee: a discard puts back only the copy this dialog read.
        { label: ITEM_WORDS[type].Holder, value: path, hint: DISCARD_HINT },
      ]}
      checking={check.kind === "checking" ? DELETION_CHECKING : null}
      loadNotice={null}
      onClose={onClose}
    />
  );
}
