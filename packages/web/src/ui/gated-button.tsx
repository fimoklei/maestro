import { Button, type ButtonProps } from "./button";
import { Tooltip } from "./tooltip";

/**
 * An action that may be unavailable, kept focusable and running nothing. It
 * keeps its plain label; its tooltip or the sentence beside it states why. One
 * element whether blocked or not, so focus stays put.
 */
export function GatedButton({
  label,
  unavailable,
  ...rest
}: Omit<
  ButtonProps,
  "children" | "blocked" | "busy" | "aria-label" | "aria-describedby"
> & {
  label: string;
  /** Why it cannot run now, or the id of the visible text that says so; null when it can. */
  unavailable: string | { statedBy: string } | null;
}) {
  const cause = typeof unavailable === "string" ? unavailable : undefined;
  const statedBy =
    typeof unavailable === "string" ? undefined : unavailable?.statedBy;
  return (
    <Tooltip label={label} detail={cause}>
      <Button
        {...rest}
        blocked={unavailable !== null}
        aria-label={label}
        aria-describedby={statedBy}
      >
        {label}
      </Button>
    </Tooltip>
  );
}
