import { useCallback, useEffect, useRef, useState } from "react";

export const SHOW_AFTER_MS = 1300;
export const HOLD_MS = 500;

export function useReadSkeleton(reading: boolean): {
  visible: boolean;
  /** The reader pressed Re-read: show the skeleton now, not after 1.3 s. */
  press: () => void;
  arrival: number | null;
} {
  const [visible, setVisible] = useState(false);
  const [arrival, setArrival] = useState<number | null>(null);
  const shownAt = useRef(0);
  const asked = useRef(true);

  const show = useCallback(() => {
    shownAt.current = Date.now();
    setVisible(true);
  }, []);

  const press = useCallback(() => {
    asked.current = true;
    show();
  }, [show]);

  const hide = useCallback(() => {
    setVisible(false);
    if (asked.current) setArrival((count) => (count ?? 0) + 1);
    asked.current = false;
  }, []);

  useEffect(() => {
    if (reading && !visible) {
      const timer = setTimeout(show, SHOW_AFTER_MS);
      return () => clearTimeout(timer);
    }
    if (!reading && visible) {
      const remaining = shownAt.current + HOLD_MS - Date.now();
      if (remaining <= 0) {
        hide();
        return;
      }
      const timer = setTimeout(hide, remaining);
      return () => clearTimeout(timer);
    }
    if (!reading) asked.current = false;
  }, [reading, visible, show, hide]);

  return { visible, press, arrival };
}
