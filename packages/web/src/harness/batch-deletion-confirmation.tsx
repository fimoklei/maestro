import { PhraseText } from "../ui/phrase-text";
import {
  deletionsKept,
  deletionsSentence,
  PER_CHANGE_PULL_REQUEST,
} from "./propose-batch-copy";
import type { BatchItem } from "./propose-batch-view";

// The confirmation's description: what the deletions delete, that each change
// gets its own pull request, then what keeps each deleted type, skills first.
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
      {[
        PER_CHANGE_PULL_REQUEST,
        ...deletionsKept(skills, deletions.length - skills),
      ].join(" ")}
    </>
  );
}
