import { useId } from "react";

// One choice outside a list: the box and its label beside it. A list of
// checkable rows is a `GroupedList` checklist instead.
export function CheckboxField({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** A write that reads the choice is running. */
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-inline">
      {/* A 24px row keeps the 16px box a 24px target. */}
      <span className="flex h-6 shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4 shrink-0 cursor-pointer accent-gray-12 disabled:cursor-not-allowed"
        />
      </span>
      <label
        htmlFor={id}
        className="flex h-6 cursor-pointer items-center font-medium font-ui text-gray-12 text-row"
      >
        {label}
      </label>
    </div>
  );
}
