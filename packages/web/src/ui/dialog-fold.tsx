import { useId, useState } from "react";
import { DialogGroupHeading } from "./dialog-group-heading";
import { GitHubMarkLink } from "./github-mark-link";

type DialogFoldItem = { name: string; url: string | null };

export function DialogFold({
  label,
  count,
  note,
  items,
}: {
  label: string;
  count: number;
  note: string | null;
  items: readonly DialogFoldItem[];
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className="-mx-dialog flex min-w-0 flex-col">
      <DialogGroupHeading
        as="h3"
        label={label}
        count={count}
        dot={null}
        note={note}
        fold={{ open, controls: listId, onToggle: () => setOpen(!open) }}
      />
      <ul
        id={listId}
        hidden={!open}
        className={
          open
            ? "m-0 flex list-none flex-col gap-tight px-dialog pt-tight pb-0"
            : "hidden"
        }
      >
        {items.map((item) => (
          <li
            key={item.name}
            className="inline-flex items-center gap-tight font-ui text-gray-12 text-row"
          >
            {item.name}
            <GitHubMarkLink
              page={
                item.url === null ? undefined : { kind: "link", url: item.url }
              }
              name={item.name}
              focusable={true}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
