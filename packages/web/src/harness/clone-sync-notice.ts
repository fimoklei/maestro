import type { CloneSync } from "@maestro/core";
import { rereadLabel } from "../ui/control-labels";
import type { NoticeContent } from "../ui/notice";

export const cloneSyncNotice = (
  sync: CloneSync,
  onRetry: () => void,
): NoticeContent | null =>
  sync === "current"
    ? null
    : {
        level: "warning",
        label: "Couldn't read your clone's last commit",
        message: `Check your clone with your Git tool, then select ${rereadLabel("Harness")}.`,
        detail:
          "Either it has no commits yet, or its .git folder is missing or damaged.",
        action: { label: rereadLabel("Harness"), onClick: onRetry },
      };
