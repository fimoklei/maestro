import type {
  HarnessStage,
  HarnessStageRow,
  HarnessState,
  PrimitiveRef,
} from "@maestro/core";
import { useState } from "react";
import { answering, type NoticeContent } from "../ui/notice";
import { named, phrase } from "../ui/phrase";
import type { DialogSlotState } from "../ui/use-dialog-slot";
import {
  type ScreenWrites,
  type Subject,
  useWriteAction,
} from "../ui/use-write-action";
import { rowId } from "./harness-columns";
import type {
  HarnessDialogPayloads,
  ReleaseWithdrawalItem,
} from "./harness-dialogs";
import { CATEGORIES_NAME } from "./item-words";
import { localDeletionNotice } from "./local-deletion-copy";
import {
  deletionNotice,
  discardNotice,
  promoteNotice,
  proposalNotice,
  restoreNotice,
} from "./notice-copy";
import { harnessPromptReadNotice } from "./prompt-copy";
import { releaseWithdrawalNotice } from "./release-withdrawal-notice-copy";
import {
  offersDiscard,
  type RowActionHandlers,
  type RunningPress,
} from "./row-actions";
import { useEditPromptOpening } from "./use-edit-prompt-flow";
import {
  type ProposalTarget,
  useDeleteLocalPrimitive,
  useDiscardChange,
  usePromoteDeletion,
  usePromotePrimitive,
  useProposalAction,
  useRestorePrimitive,
  useWithdrawFromRelease,
} from "./use-harness";
import { withdrawNotice } from "./withdraw-notice-copy";

// The Name a press's row shows, as `withListNames` gives the list.
const pressedName = (pressed: ProposalTarget): string =>
  pressed.type === "categories" ? CATEGORIES_NAME : pressed.name;

// The row a press lands on, named by the request it sent.
const pressedRow = (stage: HarnessStage, pressed: ProposalTarget) =>
  rowId({ stage, type: pressed.type, name: pressedName(pressed) });

// A press names its primitive, and the row in the stage it lands in.
const landsIn =
  (stage: HarnessStage) =>
  (_data: unknown, pressed: ProposalTarget): Subject => ({
    name: pressedName(pressed),
    rows: [pressedRow(stage, pressed)],
  });

// A push always lands in Pending review, whichever stage it was pressed in:
// the branch is now ahead (#581, #865). Its row's pane opens there.
const opensInReview = (_data: unknown, pressed: ProposalTarget): Subject => ({
  name: pressedName(pressed),
  rows: [pressedRow("pending-review", pressed)],
  opens: true,
});

// Only the list's own presses reach the categories row: View pull request,
// Open Categories in Settings, Withdraw proposal and Withdraw from release.
const primitiveOf = ({ type, name }: HarnessStageRow): PrimitiveRef | null =>
  type === "categories" ? null : { type, name };

type RowPress = "promote" | "proposal" | "edit";

export function useHarnessPresses(
  state: HarnessState | undefined,
  screen: ScreenWrites,
  dialog: DialogSlotState<HarnessDialogPayloads>,
) {
  const [lastPress, setLastPress] = useState<{
    press: RowPress;
    row: string;
  } | null>(null);
  const close = (kind: keyof HarnessDialogPayloads) => () => dialog.close(kind);
  const withdrawing = dialog.payloadOf("withdraw");
  const releaseWithdrawalTarget = dialog.payloadOf("release-withdrawal");

  const promote = usePromotePrimitive();
  const promoteWrite = useWriteAction(promote, {
    screen,
    action: "propose",
    subject: opensInReview,
    // A failure follows a press, so the variables are set.
    failure: (error) =>
      promoteNotice(error, promote.variables?.type ?? "skill"),
  });

  // A deletion never publishes by the row's press alone: it opens a
  // confirmation carrying the origin/HEAD tree the row was painted from (#580).
  const deletion = usePromoteDeletion();
  const deletionWrite = useWriteAction(deletion, {
    screen,
    action: "delete",
    subject: opensInReview,
    failure: (error) =>
      deletionNotice(error, deletion.variables?.type ?? "skill"),
  });
  const deleteLocal = useDeleteLocalPrimitive();
  const deleteLocalWrite = useWriteAction(deleteLocal, {
    screen,
    action: "delete",
    // The working tree's row: a Deletion in place, or gone where it was local only.
    subject: landsIn("pending-proposal"),
    failure: (error) =>
      localDeletionNotice(error, {
        type: deleteLocal.variables?.type ?? "skill",
        name: deleteLocal.variables?.name ?? "",
        screen: "harness",
      }),
  });

  // The press freezes what it was made against, so a check landing while the
  // confirmation stands cannot rewrite the source or close it (#915).
  const restore = useRestorePrimitive();
  // A status left unread is the outcome notice above the table instead.
  const restoreWrite = useWriteAction(restore, {
    screen,
    action: "restore",
    subject: (restored) =>
      restored.statusRead
        ? {
            name: phrase`${named(restored.name)}`,
            rows: [pressedRow("pending-proposal", restored)],
          }
        : null,
    failure: (error) =>
      restoreNotice(error, restore.variables?.type ?? "skill"),
  });

  const discard = useDiscardChange();
  const discardWrite = useWriteAction(discard, {
    screen,
    action: "discard",
    subject: landsIn("pending-proposal"),
    failure: (error) =>
      discardNotice(error, {
        type: discard.variables?.type ?? "skill",
        name: discard.variables?.name ?? "",
      }),
  });
  // Its open pull requests come from the latest read: a refusal re-reads
  // GitHub, and the notice names what it found.
  const releaseWithdrawing: ReleaseWithdrawalItem | null =
    releaseWithdrawalTarget === null
      ? null
      : {
          ...releaseWithdrawalTarget,
          ...openOf(
            releaseRows(state).find(
              (row) =>
                row.type === releaseWithdrawalTarget.type &&
                row.name === releaseWithdrawalTarget.name,
            ),
          ),
        };
  const releaseWithdrawal = useWithdrawFromRelease();
  const releaseWithdrawalWrite = useWriteAction(releaseWithdrawal, {
    screen,
    action: "withdrawFromRelease",
    // The row the withdrawal leaves under Pending proposal, which the server
    // names: for a rename, the old name's. The list leaves every stage.
    subject: (withdrawn, pressed) =>
      pressed.type === "categories"
        ? { name: CATEGORIES_NAME, leftItsRow: true }
        : {
            name: withdrawn.name,
            rows: [
              pressedRow("pending-proposal", {
                type: pressed.type,
                name: withdrawn.name,
              }),
            ],
            opens: true,
          },
    // A failure shows only in the dialog, so its item stands.
    failure: (error) =>
      releaseWithdrawing === null
        ? null
        : releaseWithdrawalNotice(error, releaseWithdrawing),
  });

  const proposalAction = useProposalAction();
  const proposalWrite = useWriteAction(proposalAction, {
    screen,
    action: ({ action, type }) =>
      action === "withdraw" && type === "categories"
        ? "withdrawListProposal"
        : action,
    // Create and reopen keep the row in Pending review. A withdrawn item
    // leaves every stage, so the screen states it in a toast.
    subject: landsIn("pending-review"),
    failure: (error) =>
      proposalAction.variables?.action === "withdraw" && withdrawing !== null
        ? withdrawNotice(error, {
            type: withdrawing.type,
            name: withdrawing.name,
            branch: withdrawing.branch,
            number: withdrawing.number,
          })
        : proposalNotice(error),
  });

  const reading = useEditPromptOpening((opened) =>
    dialog.openUnlessStanding("edit-prompt", opened),
  );

  const shownInWithdrawDialog = withdrawing !== null;
  const failures: Record<RowPress, NoticeContent | null> = {
    promote: promoteWrite.failure,
    proposal: shownInWithdrawDialog ? null : proposalWrite.failure,
    edit:
      reading.readRefusal === null
        ? null
        : answering(
            harnessPromptReadNotice(reading.readRefusal.error),
            reading.readRefusal.error,
          ),
  };
  const noticeOn = (id: string): NoticeContent | null =>
    lastPress?.row === id ? failures[lastPress.press] : null;

  // The row whose press is writing, so its ⋮ and foot button spin. A
  // withdrawal runs from its dialog, which shows its own.
  const promoting = promote.variables;
  const proposing = proposalAction.variables;
  const running: (RunningPress & { id: string }) | null =
    promote.isPending && promoting !== undefined
      ? {
          id: pressedRow(promoting.pressedIn, promoting),
          action: "propose",
          number: null,
        }
      : proposalAction.isPending &&
          proposing !== undefined &&
          proposing.action !== "withdraw"
        ? {
            id: pressedRow("pending-review", proposing),
            action: proposing.action,
            number: proposing.number ?? null,
          }
        : null;

  const pressOn = (press: RowPress, row: HarnessStageRow) => {
    const pressed = { press, row: rowId(row) };
    setLastPress(pressed);
    return {
      opensOnRefusal: pressed.row,
      onError: () => setLastPress(pressed),
    };
  };

  const slotAfterPress = () => {
    setLastPress(null);
    return dialog;
  };

  const withdrawWrite: typeof proposalWrite = {
    ...proposalWrite,
    run: (variables, then) =>
      proposalWrite.run(variables, {
        ...then,
        onError: (error) => {
          setLastPress({
            press: "proposal",
            row: pressedRow("pending-review", variables),
          });
          then?.onError?.(error);
        },
      }),
  };

  const handlers: Omit<RowActionHandlers, "openCategories"> = {
    promote: (row) => {
      const item = primitiveOf(row);
      if (item === null) return;
      if (row.change === "deletion") {
        deletion.reset();
        slotAfterPress().open("deletion", { ...row, ...item });
        return;
      }
      promoteWrite.run(
        { ...item, pressedIn: row.stage },
        pressOn("promote", row),
      );
    },
    create: (row) => {
      const item = primitiveOf(row);
      if (item !== null)
        proposalWrite.run(
          { action: "create", ...item },
          pressOn("proposal", row),
        );
    },
    reopen: (row, number) => {
      const item = primitiveOf(row);
      if (item !== null)
        proposalWrite.run(
          { action: "reopen", ...item, number },
          pressOn("proposal", row),
        );
    },
    edit: (row) => {
      const { onError, opensOnRefusal } = pressOn("edit", row);
      reading.start(row.name, () => {
        onError();
        screen.open(opensOnRefusal);
      });
    },
    withdraw: (row, number) => {
      proposalAction.reset();
      slotAfterPress().open("withdraw", {
        type: row.type,
        name: row.name,
        change: row.change,
        branch: row.branch,
        number,
      });
    },
    deleteLocal: (row) => {
      const item = primitiveOf(row);
      if (item === null) return;
      deleteLocal.reset();
      // Frozen at the press: two stages carry Delete skill, and the row it
      // came from turns into a Deletion once the folder is gone.
      slotAfterPress().open("local-deletion", {
        ...item,
        path: row.path,
        localOnly: row.localOnly,
      });
    },
    discard: (row) => {
      const item = primitiveOf(row);
      if (item === null || !offersDiscard(row)) {
        return;
      }
      discard.reset();
      // Frozen at the press, like a restore: a later read never rewrites the
      // tree the author confirms.
      slotAfterPress().open("discard", {
        ...item,
        path: row.path,
        seenRemoteTree: row.remoteTree,
      });
    },
    withdrawFromRelease: (row) => {
      releaseWithdrawal.reset();
      // Frozen at the press: the dialog's copy follows the row it was opened from.
      slotAfterPress().open("release-withdrawal", {
        type: row.type,
        name: row.name,
        path: row.path,
        change: row.change,
        previousName: row.previousName,
        mergedRequest: row.mergedRequest,
      });
    },
    restore: (row, commit) => {
      const item = primitiveOf(row);
      if (item === null) return;
      restore.reset();
      slotAfterPress().open("restore", {
        ...item,
        path: row.path,
        commit,
        hasRequest: row.requests.length > 0,
      });
    },
  };

  return {
    promote,
    deletion,
    deleteLocal,
    restore,
    discard,
    proposalAction,
    deletionWrite,
    deleteLocalWrite,
    restoreWrite,
    discardWrite,
    releaseWithdrawalWrite,
    withdrawWrite,
    handlers,
    running,
    noticeOn,
    // Left unreset, so a landed deletion still names the row that just moved
    // after its dialog closes. The next press resets it (#580, #581).
    closeConfirmation: close("deletion"),
    closeLocalDeletion: close("local-deletion"),
    closeRestore: close("restore"),
    closeDiscard: close("discard"),
    closeWithdrawal: close("withdraw"),
    releaseWithdrawing,
    closeReleaseWithdrawal: close("release-withdrawal"),
  };
}

// Unknown where the row left the latest read.
const openOf = (
  row: HarnessStageRow | undefined,
): Pick<HarnessStageRow, "openRequests" | "openByOther"> => ({
  openRequests: row?.openRequests ?? null,
  openByOther: row?.openByOther ?? false,
});

function releaseRows(state: HarnessState | undefined): HarnessStageRow[] {
  const stage = state?.stages.release;
  return stage?.outcome === "read" ? stage.rows : [];
}
