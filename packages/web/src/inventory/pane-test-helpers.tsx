import { useSearchParams } from "react-router";

export function HarnessRowProbe() {
  const [params] = useSearchParams();
  return <p>harness opens {params.get("open")?.split(":").join(" ")}</p>;
}

export const paneFacts = (pane: {
  getAllByRole: (role: "term") => HTMLElement[];
}) =>
  pane
    .getAllByRole("term")
    .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
