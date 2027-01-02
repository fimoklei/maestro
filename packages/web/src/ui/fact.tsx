import { cn } from "./cn";

// A label over its value, inside the caller's own <dl>.
export function Fact({
  label,
  value,
  wrap = false,
  title,
  machine = true,
}: {
  label: string;
  value: string;
  /** For a value with no break in it — a full commit or tree hash. */
  wrap?: boolean;
  /** The whole value on hover, where the visible one is shortened. */
  title?: string;
  /** False for a plain word, which Geist Mono never sets. */
  machine?: boolean;
}) {
  return (
    <div className="m-0 flex min-w-0 flex-col">
      <dt className="mb-1.5 font-ui text-gray-11 text-meta">{label}</dt>
      <dd
        className={cn(
          "m-0 text-gray-12 text-row",
          machine ? "font-mono" : "font-ui",
          wrap ? "break-all" : "truncate",
        )}
        title={title}
        translate={machine ? "no" : undefined}
      >
        {value}
      </dd>
    </div>
  );
}
