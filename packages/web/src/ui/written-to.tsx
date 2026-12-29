import { WRITTEN_TO } from "./dialog-copy";
import { GroupedList } from "./grouped-list";
import type { Problem } from "./notice";
import type { Copy } from "./phrase";
import { PhraseText } from "./phrase-text";

export type WrittenToRow = {
  path: string;
  muted: boolean;
  fact: Copy;
  problem: Problem | null;
};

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
