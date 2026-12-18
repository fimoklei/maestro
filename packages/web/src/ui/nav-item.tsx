import { type MouseEventHandler, type ReactNode, useId } from "react";
import { UNKNOWN_COUNT } from "../shell/sidebar-copy";
import { cn } from "./cn";
import { HOVER_TRANSITION } from "./hover-transition";
import { motionMark } from "./motion";
import { SignalDot } from "./signal-dot";
import { Tooltip } from "./tooltip";

// No left-edge bar on the active row: blue is reserved for focus and selection (#991).

export interface NavItemProps {
  icon?: ReactNode;
  /** View name in sentence case, e.g. "Deploy-state". */
  label: string;
  active?: boolean;
  /** Inert (first-run welcome): visually dimmed and non-interactive. */
  disabled?: boolean;
  /** What waits on this screen (#1115); `unknown` is a read that failed, `cause` names it. */
  counter?:
    | { text: string; unknown: false }
    | { text: string; unknown: true; cause: string | null }
    | null;
  /** A dot after the label; its text is the row's description. */
  signal?: string | null;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  className?: string;
}

export function NavItem({
  icon,
  label,
  active = false,
  disabled = false,
  counter = null,
  signal = null,
  onClick,
  className,
}: NavItemProps) {
  const signalId = useId();
  const button = (
    <button
      {...motionMark("press")}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={active ? "page" : undefined}
      aria-describedby={signal === null ? undefined : signalId}
      className={cn(
        "flex h-control w-full items-center gap-inline rounded-control px-inline text-left font-ui text-row",
        HOVER_TRANSITION,
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        active
          ? "bg-gray-4 font-medium text-gray-12"
          : "bg-transparent text-gray-11 enabled:hover:bg-gray-3 enabled:hover:text-gray-12",
        className,
      )}
    >
      {icon === undefined ? null : (
        <span aria-hidden="true" className="flex shrink-0 items-center">
          {icon}
        </span>
      )}
      <span className="grow truncate">{label}</span>
      {signal === null ? null : <SignalDot id={signalId} text={signal} />}
      {counter === null ? null : counter.unknown ? (
        <span className="shrink-0 text-gray-11 text-meta">
          <span aria-hidden="true">{counter.text}</span>
          <span className="sr-only">{UNKNOWN_COUNT.spoken}</span>
        </span>
      ) : (
        <span className="shrink-0 whitespace-nowrap text-amber-11 text-meta">
          {counter.text}
        </span>
      )}
    </button>
  );
  return counter?.unknown && counter.cause !== null ? (
    <Tooltip label={label} detail={counter.cause}>
      {button}
    </Tooltip>
  ) : (
    button
  );
}
