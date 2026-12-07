import { useLocation } from "react-router";
import { harnessArrival } from "../harness/harness-route";

export function HarnessRowProbe() {
  const open = harnessArrival(useLocation().state).openPrimitive;
  return (
    <p>
      harness opens {open?.stage} {open?.type} {open?.name}
    </p>
  );
}

export const paneFacts = (pane: {
  getAllByRole: (role: "term") => HTMLElement[];
}) =>
  pane
    .getAllByRole("term")
    .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
