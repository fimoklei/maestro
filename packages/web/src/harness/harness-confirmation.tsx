import type { HarnessStageRow } from "@maestro/core";
import type { ComponentProps } from "react";
import type { ActionKey } from "../ui/busy-copy";
import { Card } from "../ui/card";
import { Dialog } from "../ui/dialog";
import { Fact } from "../ui/fact";
import { Notice, type NoticeContent } from "../ui/notice";
import type { Copy } from "../ui/phrase";
import { PhraseText } from "../ui/phrase-text";
import { StatusLine } from "../ui/status-line";
import { rowWords } from "./item-words";

/** A fact the card shows after the item's own name. */
type ConfirmationFact = Omit<ComponentProps<typeof Fact>, "wrap">;

/** The danger action a Harness confirmation runs. */
type ConfirmationAction = {
  label: string;
  /** Picks the busy label from `busy-copy`. */
  verb: ActionKey;
  /** Why it cannot run, beyond a check under way; `null` when it can. */
  unavailable: string | null;
  run: () => void;
};

/** The one layout every Harness confirmation shares. */
export function HarnessConfirmation({
  type,
  name,
  title,
  action,
  running,
  failure,
  changes,
  stays,
  facts,
  checking,
  loadNotice,
  onClose,
}: {
  type: HarnessStageRow["type"];
  name: string;
  title: string;
  action: ConfirmationAction;
  running: boolean;
  failure: NoticeContent | null;
  changes: Copy | null;
  stays: Copy | null;
  facts: readonly ConfirmationFact[];
  checking: string | null;
  loadNotice: NoticeContent | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      title={title}
      version={null}
      announce={false}
      description={
        changes === null ? null : (
          <>
            <span>
              <PhraseText copy={changes} />
            </span>
            {stays === null ? null : (
              <>
                {" "}
                <span data-stays="">
                  <PhraseText copy={stays} />
                </span>
              </>
            )}
          </>
        )
      }
      phase={running ? "running" : "idle"}
      action={{
        label: action.label,
        verb: action.verb,
        tone: "danger",
        unavailable: checking ?? action.unavailable,
        onRun: action.run,
      }}
      failure={failure}
      fieldsChanged={false}
      band={null}
      below={
        <>
          {checking === null ? null : <StatusLine>{checking}</StatusLine>}
          <Notice trigger="load" notice={loadNotice} />
        </>
      }
      onClose={onClose}
    >
      <Card padded>
        <dl className="flex flex-wrap gap-x-panel gap-y-cell">
          <Fact label={rowWords(type).Noun} value={name} wrap machine={false} />
          {facts.map((fact) => (
            <Fact key={fact.label} {...fact} wrap />
          ))}
        </dl>
      </Card>
    </Dialog>
  );
}
