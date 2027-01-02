import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "./cn";
import { FOCUS_RING } from "./focus-ring";
import { Icon } from "./icon";
import { STATUS_TOKENS, type StatusFamily } from "./status-family";

type GroupFold = { open: boolean; controls: string; onToggle: () => void };

export function DialogGroupHeading({
  as: Tag,
  label,
  count,
  dot,
  note,
  fold,
  headsGroups = false,
}: {
  as: "legend" | "h3" | "h4";
  label: string;
  count: number | null;
  dot: StatusFamily | null;
  note: string | null;
  fold: GroupFold | null;
  headsGroups?: boolean;
}) {
  const name = (
    <span className="flex min-w-0 items-center gap-inline">
      {dot === null ? null : (
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 flex-none rounded-full",
            STATUS_TOKENS[dot].dot,
          )}
        />
      )}
      {count === null ? label : `${label} · ${count}`}
    </span>
  );
  return (
    <Tag
      className={cn(
        "m-0 flex h-row w-full items-end px-dialog pb-tight font-medium font-ui text-meta",
        headsGroups ? "text-gray-12" : "text-gray-11",
      )}
    >
      {fold === null ? (
        name
      ) : (
        <button
          type="button"
          aria-expanded={fold.open}
          aria-controls={fold.controls}
          onClick={fold.onToggle}
          className={cn(
            "-ml-tight inline-flex min-h-6 cursor-pointer items-center gap-tight rounded-control pr-tight font-medium text-gray-11 hover:bg-gray-4",
            FOCUS_RING,
          )}
        >
          <Icon of={fold.open ? ChevronDown : ChevronRight} />
          {name}
        </button>
      )}
      {note === null ? null : (
        <span className="inline-flex min-h-6 items-center whitespace-pre font-normal">
          <span aria-hidden="true">· </span>
          {note}
        </span>
      )}
    </Tag>
  );
}
