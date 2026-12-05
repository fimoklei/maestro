import { GitHubMarkLink } from "./github-mark-link";

type DialogFoldItem = { name: string; url: string | null };

export function DialogFold({
  heading,
  note,
  items,
}: {
  heading: string;
  note: string | null;
  items: readonly DialogFoldItem[];
}) {
  return (
    <details className="flex flex-col gap-tight">
      <summary className="cursor-pointer font-ui text-gray-11 text-meta hover:text-gray-12 motion-safe:transition-colors">
        <h3 className="inline font-ui text-inherit text-meta">{heading}</h3>
        {note === null ? null : (
          <span className="font-ui text-meta">
            <span aria-hidden="true"> · </span>
            <span>{note}</span>
          </span>
        )}
      </summary>
      <ul className="m-0 flex list-none flex-col gap-tight p-0 pt-tight">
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
    </details>
  );
}
