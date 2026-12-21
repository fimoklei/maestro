import { X } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { motionMark } from "./motion";

const CLEAR_SELECTION = "Clear selection";
const selectedCount = (count: number) => `${count} selected`;
const hiddenByFilterLine = (hidden: number) =>
  `· ${hidden} hidden by the filter`;

function useRows(bar: RefObject<HTMLElement | null>) {
  const [rows, setRows] = useState<"one" | "two">("one");
  const [, setResizes] = useState(0);
  useLayoutEffect(() => {
    const element = bar.current;
    if (element === null) return;
    const shown = element.dataset.rows;
    element.dataset.rows = "one";
    const fits = element.scrollWidth <= element.clientWidth;
    element.dataset.rows = shown;
    setRows(fits ? "one" : "two");
  });
  useLayoutEffect(() => {
    const panel = bar.current?.parentElement;
    if (!panel || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setResizes((count) => count + 1));
    observer.observe(panel);
    return () => observer.disconnect();
  }, [bar]);
  return rows;
}

export function SelectionBar({
  count,
  hiddenCount = 0,
  onClear,
  children,
}: {
  count: number;
  /** Chosen rows the current search or filter keeps off screen. */
  hiddenCount?: number;
  onClear: () => void;
  /** The actions on the selection. */
  children: ReactNode;
}) {
  const countId = useId();
  const bar = useRef<HTMLFieldSetElement>(null);
  const rows = useRows(bar);
  return (
    <fieldset
      ref={bar}
      {...motionMark("float-in")}
      aria-labelledby={countId}
      data-rows={rows}
      className="group/bar sticky bottom-section z-20 mx-auto mt-cell mb-section flex w-fit min-w-0 max-w-[calc(100%-var(--spacing-page))] items-center gap-cell rounded-float border border-gray-7 bg-gray-2 py-tight pr-tight pl-panel font-ui shadow-float data-[rows=two]:flex-wrap data-[rows=two]:pb-panel"
    >
      <span
        id={countId}
        className="whitespace-nowrap text-gray-12 text-row tabular-nums"
      >
        {selectedCount(count)}
      </span>
      {hiddenCount > 0 ? (
        <span className="whitespace-nowrap text-gray-11 text-meta tabular-nums">
          {hiddenByFilterLine(hiddenCount)}
        </span>
      ) : null}
      <div className="contents group-data-[rows=two]/bar:order-last group-data-[rows=two]/bar:grid group-data-[rows=two]/bar:basis-full group-data-[rows=two]/bar:auto-cols-fr group-data-[rows=two]/bar:grid-flow-col group-data-[rows=two]/bar:gap-cell group-data-[rows=two]/bar:pr-cell group-data-[rows=two]/bar:[&>button]:justify-center">
        {children}
      </div>
      <IconButton
        className="group-data-[rows=two]/bar:ml-auto"
        label={CLEAR_SELECTION}
        variant="ghost"
        onClick={onClear}
      >
        <Icon of={X} />
      </IconButton>
    </fieldset>
  );
}
