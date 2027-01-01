import { useRef } from "react";
import { SubListHeading } from "../ui/sub-list-heading";
import { SubListValueRow } from "../ui/sub-list-row";
import { GLOBAL_FOLDERS } from "./deploy-state-copy";
import type { FolderRow } from "./target-rows";

export function GlobalFolders({ folders }: { folders: readonly FolderRow[] }) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <section className="mb-section">
      <SubListHeading
        label={GLOBAL_FOLDERS}
        count={folders.length}
        headingRef={heading}
      />
      <ul
        aria-label={GLOBAL_FOLDERS}
        className="m-0 list-none border-divider border-t p-0"
      >
        {folders.map((folder) => (
          <SubListValueRow
            key={folder.path}
            status={folder.word}
            value={folder.path}
            muted={!folder.detected}
            meta={folder.meta}
          />
        ))}
      </ul>
    </section>
  );
}
