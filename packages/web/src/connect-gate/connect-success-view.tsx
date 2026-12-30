import type { ConnectOutcome } from "@maestro/core";
import { useEffect, useRef } from "react";
import { COPY_HARNESS_CATEGORIES } from "../categories/categories-copy";
import { ACTIONS } from "../ui/busy-copy";
import { Button } from "../ui/button";
import { CheckboxField } from "../ui/checkbox-field";
import { Fact } from "../ui/fact";
import { placeFocus } from "../ui/focus-origin";
import { motionMark, useMotionCue } from "../ui/motion";
import { Notice } from "../ui/notice";
import {
  CONNECTED_TITLE,
  CONTINUE_TO_FIRST_VIEW,
  CONTINUE_TO_HARNESS,
  COPY_LATER_HINT,
  CREATED_TITLE,
  connectedMessage,
  NO_SKILLS_YET,
  PRIVATE_HARNESS_ACCESS,
} from "./connect-gate-copy";

/** The checkbox that copies the Harness categories on continue. */
type CategoriesCopyOffer = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

export type ConnectSuccessViewProps = {
  outcome: ConnectOutcome;
  // Null where the released count could not be read (#841).
  primitiveCount: number | null;
  inventoryPath: string;
  /** Null where the latest release holds no valid category. */
  copyOffer: CategoriesCopyOffer | null;
  /** The copy that continue runs. */
  copying: boolean;
  onContinue: () => void;
};

type CompletionCopy = {
  title: string;
  message: string;
  detail?: string;
  continueLabel: string;
};

function completionCopy(
  outcome: ConnectOutcome,
  primitiveCount: number | null,
): CompletionCopy {
  switch (outcome) {
    case "found":
      return {
        title: CONNECTED_TITLE,
        message: connectedMessage(primitiveCount),
        continueLabel: CONTINUE_TO_FIRST_VIEW,
      };
    case "joined":
      // Only a clone can be someone else's private repository.
      return {
        title: CONNECTED_TITLE,
        message: connectedMessage(primitiveCount),
        detail: PRIVATE_HARNESS_ACCESS,
        continueLabel: CONTINUE_TO_FIRST_VIEW,
      };
    case "scaffolded":
      return {
        title: CREATED_TITLE,
        message: NO_SKILLS_YET,
        continueLabel: CONTINUE_TO_HARNESS,
      };
  }
}

export function ConnectSuccessView({
  outcome,
  primitiveCount,
  inventoryPath,
  copyOffer,
  copying,
  onContinue,
}: ConnectSuccessViewProps) {
  const copy = completionCopy(outcome, primitiveCount);
  const continueRef = useRef<HTMLButtonElement>(null);
  const landing = useMotionCue("connect-land", 1);

  useEffect(() => placeFocus(continueRef.current), []);

  return (
    // No auto-navigate: the outcome has its own continue button.
    <div
      {...(landing ? motionMark("connect-land") : {})}
      className="flex flex-col gap-cell"
    >
      <div data-land-notice="">
        <Notice
          trigger="user-action"
          notice={{
            level: "success",
            label: copy.title,
            message: copy.message,
            detail: copy.detail,
          }}
        />
      </div>
      <div data-land-block="" className="flex flex-col gap-cell">
        <dl className="m-0">
          <Fact label="Local folder" value={inventoryPath} wrap />
        </dl>
        {copyOffer === null ? null : (
          <CheckboxField
            label={COPY_HARNESS_CATEGORIES}
            hint={COPY_LATER_HINT}
            checked={copyOffer.checked}
            onChange={copyOffer.onCheckedChange}
            disabled={copying}
          />
        )}
        <div>
          <Button
            ref={continueRef}
            variant="primary"
            busy={copying}
            onClick={onContinue}
          >
            {copying ? ACTIONS.copy.busy : copy.continueLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
