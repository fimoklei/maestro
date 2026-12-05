import { cn } from "./cn";
import { STATUS_TOKENS, type StatusFamily } from "./status-family";

export function DialogGroupHeading({
  as: Tag,
  label,
  count,
  dot,
}: {
  as: "legend" | "h3" | "h4";
  label: string;
  count: number | null;
  dot: StatusFamily | null;
}) {
  return (
    <Tag className="m-0 flex h-row w-full items-end px-dialog pb-tight font-medium font-ui text-gray-11 text-meta">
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
    </Tag>
  );
}
