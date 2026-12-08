import { type ReactNode, useId } from "react";
import { cn } from "./cn";
import { STATUS_TOKENS } from "./status-family";

export type ConsentOffer = {
  label: ReactNode;
  sentence: ReactNode | null;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
};

const FRAMES = {
  row: "border-t px-dialog py-inline",
  field: "rounded-control border p-inline",
} as const;

export function Consent({
  consent,
  frame,
}: {
  consent: ConsentOffer;
  frame: keyof typeof FRAMES;
}) {
  const id = useId();
  return (
    <div
      className={cn(
        FRAMES[frame],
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
