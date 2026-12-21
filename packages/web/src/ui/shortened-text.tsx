import { type ReactNode, useState } from "react";
import { cn } from "./cn";
import { Tooltip } from "./tooltip";

export function ShortenedText({
  text,
  focusable = false,
  className,
  children,
}: {
  text: string;
  focusable?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const [shortened, setShortened] = useState(false);
  const shown = (
    <span
      data-name=""
      tabIndex={focusable && shortened ? 0 : undefined}
      ref={(element) => {
        if (element === null) return;
        const measure = () =>
          setShortened(element.scrollWidth > element.clientWidth);
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
      }}
      className={cn("block truncate", className)}
    >
      {children ?? text}
    </span>
  );
  return shortened ? <Tooltip label={text}>{shown}</Tooltip> : shown;
}
