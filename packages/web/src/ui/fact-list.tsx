import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";
import { FOCUS_RING } from "./focus-ring";
import { Tooltip } from "./tooltip";

export function FactList({
  size,
  children,
}: {
  /** The text size of the surface: `row` in the detail pane, `meta` in a card. */
  size: "row" | "meta";
  children: ReactNode;
}) {
  return (
    <dl
      className={cn(
        "m-0 grid grid-cols-[auto_1fr] items-center gap-x-panel gap-y-inline",
        size === "row" ? "text-row" : "text-meta",
      )}
    >
      {children}
    </dl>
  );
}

export function FocusableText({
  className,
  ...trigger
}: ComponentProps<"span">) {
  return (
    <span
      {...trigger}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a tooltip trigger, so its text opens from the keyboard too (#1123)
      tabIndex={0}
      className={cn("rounded-control", FOCUS_RING, className)}
    />
  );
}

export function FactRow({
  label,
  machine = false,
  fullValue,
  action,
  wrap = false,
  children,
}: {
  label: string;
  /** A version, tag, path, ref or hash: the one thing Geist Mono sets. */
  machine?: boolean;
  /** The whole value on hover and focus, where the row shortens it. */
  fullValue?: string;
  /** One control beside the value, for an action that changes this fact. */
  action?: ReactNode;
  /** A value that is the fact itself, such as a branch: it wraps. */
  wrap?: boolean;
  children: ReactNode;
}) {
  const value =
    fullValue === undefined ? (
      children
    ) : (
      <Tooltip label={fullValue}>
        <FocusableText className="block truncate">{children}</FocusableText>
      </Tooltip>
    );
  return (
    <>
      <dt className="font-ui text-gray-11 text-meta">{label}</dt>
      <dd
        translate={machine ? "no" : undefined}
        className={cn(
          "m-0 min-w-0 text-gray-12",
          // The tooltip trigger shortens itself, so its focus ring is not clipped.
          wrap
            ? "break-words"
            : fullValue === undefined && action === undefined && "truncate",
          machine ? "font-mono" : "font-ui",
        )}
      >
        {action === undefined ? (
          value
        ) : (
          <span className="flex items-center justify-between gap-inline">
            <span
              className={cn("min-w-0", fullValue === undefined && "truncate")}
            >
              {value}
            </span>
            <span className="flex flex-none">{action}</span>
          </span>
        )}
      </dd>
    </>
  );
}
