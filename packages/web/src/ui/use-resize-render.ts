import { type RefObject, useLayoutEffect, useState } from "react";

export function useResizeRender(
  ref: RefObject<Element | null>,
  observed: (element: Element) => Element | null,
  present: boolean,
): void {
  const [, setResizes] = useState(0);
  useLayoutEffect(() => {
    const element =
      present && ref.current !== null ? observed(ref.current) : null;
    if (element === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setResizes((count) => count + 1));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, observed, present]);
}
