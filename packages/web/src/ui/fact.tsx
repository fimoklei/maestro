import { useId } from "react";
import { cn } from "./cn";
import type { Copy } from "./phrase";
import { PhraseText } from "./phrase-text";

// A label over its value, inside the caller's own <dl>.
export function Fact({
  label,
  value,
  wrap = false,
  hint,
  title,
  machine = true,
}: {
  label: string;
  value: string;
  /** For a value with no break in it — a full commit or tree hash. */
  wrap?: boolean;
  /** What a label cannot say — read as the value's description, not beside it. */
  hint?: Copy;
  /** The whole value on hover, where the visible one is shortened. */
  title?: string;
  /** False for a plain word, which Geist Mono never sets. */
  machine?: boolean;
}) {
  const hintId = useId();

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
        aria-describedby={hint ? hintId : undefined}
      >
        {value}
      </dd>
      {hint ? (
        <p className="m-0 mt-1.5 font-ui text-meta text-gray-11" id={hintId}>
          <PhraseText copy={hint} />
        </p>
      ) : null}
    </div>
  );
}
