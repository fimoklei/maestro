import { PhraseText } from "../ui/phrase-text";
import { deletionsKept, deletionsSentence } from "./propose-batch-copy";
import type { BatchItem } from "./propose-batch-view";

export function BatchDeletionDescription({
  items,
  origin,
}: {
  items: readonly BatchItem[];
  origin: string;
}) {
  const deletions = items.filter((item) => item.change === "deletion");
  const skills = deletions.filter((item) => item.type === "skill").length;
  return (
    <>
      <PhraseText copy={deletionsSentence(deletions, origin)} />{" "}
      {deletionsKept(skills, deletions.length - skills).join(" ")}
    </>
  );
}
