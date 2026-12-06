import type { ComponentProps } from "react";
import { cn } from "./cn";

type ScrollRegionProps = Omit<ComponentProps<"div">, "ref"> & {
  as?: "div" | "aside";
};

export function ScrollRegion({
  as: Element = "div",
  className,
  ...props
}: ScrollRegionProps) {
  return (
    <Element
      {...props}
      className={cn(
        "relative min-h-0 overflow-y-auto overflow-x-hidden",
        className,
      )}
    />
  );
}
