import { useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router";
import { harnessArrival } from "./harness-route";
import { HarnessView } from "./harness-view";

// A write's result is said once: dropped from the history entry, a reload or
// a return does not replay it.
export function HarnessScreen() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  // Once per history entry: a new `written` each render would settle again.
  const arrival = useMemo(() => harnessArrival(state), [state]);
  const written = arrival.written ?? null;
  useEffect(() => {
    if (written === null) return;
    navigate({ pathname, search }, { replace: true, state: null });
  }, [written, navigate, pathname, search]);
  return <HarnessView written={written} />;
}
