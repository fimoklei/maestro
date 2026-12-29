import { GroupedList } from "../ui/grouped-list";
import { PhraseText } from "../ui/phrase-text";
import { WRITTEN_TO, type WrittenToRow } from "./written-to-copy";

export function WrittenTo({ rows }: { rows: readonly WrittenToRow[] }) {
  return (
    <GroupedList
      groups={[
        {
          tone: "neutral",
          legend: WRITTEN_TO,
          rows: rows.map(({ path, muted, fact, problem }) => ({
            key: path,
            name: path,
            machineName: true,
            muted,
            sentence: <PhraseText copy={fact} />,
            ...(problem === null ? {} : { problem }),
          })),
        },
      ]}
      checklist={null}
      live={null}
    />
  );
}
