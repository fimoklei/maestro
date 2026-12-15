import { useId } from "react";
import { cn } from "./cn";
import { DialogGroupHeading } from "./dialog-group-heading";
import { HOVER_TRANSITION } from "./hover-transition";
import type { Copy } from "./phrase";
import { PhraseText } from "./phrase-text";

type ChoiceCard<V extends string> = {
  value: V;
  label: string;
  detail: string;
};

export function ChoiceCards<V extends string>({
  label,
  options,
  value,
  onChange,
  note,
}: {
  label: string;
  options: readonly ChoiceCard<V>[];
  value: V;
  onChange: (value: V) => void;
  note: Copy | null;
}) {
  const id = useId();
  return (
    <fieldset className="m-0 flex min-w-0 flex-col border-0 p-0 pb-panel">
      <DialogGroupHeading
        as="legend"
        label={label}
        count={null}
        dot={null}
        note={null}
        fold={null}
      />
      <div className="flex flex-wrap gap-inline px-dialog">
        {options.map((option) => {
          const chosen = option.value === value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex min-w-0 flex-1 basis-24 cursor-pointer flex-col gap-tight rounded-control border bg-gray-1 p-cell",
                HOVER_TRANSITION,
                chosen ? "border-gray-12" : "border-gray-7 hover:bg-gray-3",
              )}
            >
              <span className="flex min-w-0 items-center gap-inline">
                <input
                  type="radio"
                  name={id}
                  value={option.value}
                  checked={chosen}
                  aria-labelledby={`${id}-${option.value}-label`}
                  aria-describedby={`${id}-${option.value}`}
                  onChange={() => onChange(option.value)}
                  className="size-4 shrink-0 cursor-pointer accent-gray-12"
                />
                <span
                  id={`${id}-${option.value}-label`}
                  className="truncate font-medium font-ui text-gray-12 text-row"
                >
                  {option.label}
                </span>
              </span>
              <span
                id={`${id}-${option.value}`}
                translate="no"
                className="truncate font-mono text-gray-11 text-meta"
              >
                {option.detail}
              </span>
            </label>
          );
        })}
      </div>
      {note === null ? null : (
        <p className="m-0 mt-inline px-dialog font-ui text-gray-11 text-meta">
          <PhraseText copy={note} />
        </p>
      )}
    </fieldset>
  );
}
