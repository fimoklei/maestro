// Adapted from Spectrum UI (Apache-2.0)
import { cn } from "./cn";

// Decorative: the status region already says a read is running.
export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span
      aria-hidden="true"
      style={style}
      className={cn(
        "skeleton-shimmer block h-2 rounded-chip bg-gray-4",
        className,
      )}
    />
  );
}
