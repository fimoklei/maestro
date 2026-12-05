import { type ReactNode, useId } from "react";
import { cn } from "./cn";
import { LIST_TOKENS, STATUS_TOKENS, type StatusFamily } from "./status-family";

export const DIALOG_LIST =
  "m-0 flex min-w-0 list-none flex-col divide-y divide-divider p-0";

export type DialogRowConsent = {
  label: ReactNode;
  sentence: ReactNode | null;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
};

export function DialogRow({
  id,
  lead,
  name,
  trailing,
  under,
  consent,
  tone,
}: {
  id?: string;
  lead: ReactNode;
  name: ReactNode;
  trailing: ReactNode;
  under: ReactNode;
  consent: DialogRowConsent | readonly DialogRowConsent[] | null;
  tone: StatusFamily;
}) {
  const consents =
    consent === null ? [] : "label" in consent ? [consent] : consent;
  return (
    <li id={id} className={cn("flex min-w-0 flex-col", LIST_TOKENS[tone].fill)}>
      <div className="flex min-h-dialog-row min-w-0 flex-col justify-center gap-y-tight px-dialog py-tight">
        <div className="flex min-w-0 items-center gap-x-inline">
          {lead}
          <span className="min-w-0 flex-1 font-medium font-ui text-gray-12 text-row wrap-break-word">
            {name}
          </span>
          {trailing}
        </div>
        {under === null ? null : (
          <div className={cn(lead !== null && "pl-6")}>{under}</div>
        )}
      </div>
      {consents.map((held, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the consents keep their order
        <Consent key={index} consent={held} />
      ))}
    </li>
  );
}

function Consent({ consent }: { consent: DialogRowConsent }) {
  const id = useId();
  return (
    <div
      className={cn(
        "border-t px-dialog py-inline",
        STATUS_TOKENS.attention.fill,
        STATUS_TOKENS.attention.edge,
      )}
    >
      <div className="flex min-w-0 items-start gap-inline font-ui">
        <input
          id={`${id}-box`}
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 cursor-pointer accent-gray-12"
          checked={consent.checked}
          disabled={consent.disabled}
          aria-describedby={consent.sentence === null ? undefined : id}
          onChange={consent.onToggle}
        />
        <span className="flex min-w-0 flex-col gap-tight">
          <label
            htmlFor={`${id}-box`}
            className="cursor-pointer font-medium text-gray-12 text-row wrap-break-word"
          >
            {consent.label}
          </label>
          {consent.sentence === null ? null : (
            <span id={id} className="text-gray-11 text-meta wrap-anywhere">
              {consent.sentence}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
