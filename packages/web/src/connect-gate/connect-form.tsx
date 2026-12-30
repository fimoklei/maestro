import { type FormEvent, useEffect, useId, useRef } from "react";
import { ACTIONS } from "../ui/busy-copy";
import { Button } from "../ui/button";
import { placeFocus } from "../ui/focus-origin";
import { Notice, type NoticeContent } from "../ui/notice";
import { PathField } from "../ui/path-field";
import { plainText } from "../ui/phrase";
import { StatusLine } from "../ui/status-line";
import type { FolderChooser } from "../ui/use-folder-chooser";

import { CLONE_WAIT, CONNECT_HARNESS, PATH_LABEL } from "./connect-gate-copy";
import { isGitHubUrl } from "./github-url";

export type ConnectFormProps = {
  path: string;
  onPathChange: (path: string) => void;
  pathChooser: FolderChooser;
  /** A refusal of the path, or the scaffold offer. */
  notice?: NoticeContent | null;
  onSubmit: () => void;
  isPending?: boolean;
  /** A scaffold running beside the form takes submit down with it (#556). */
  submitDisabled?: boolean;
};

export function ConnectForm({
  path,
  onPathChange,
  pathChooser,
  notice = null,
  onSubmit,
  isPending = false,
  submitDisabled = false,
}: ConnectFormProps) {
  const noticeId = useId();
  const pathRef = useRef<HTMLInputElement>(null);

  useEffect(() => placeFocus(pathRef.current), []);

  // A refused submit hands focus back to the field to fix (#214). Keyed on
  // the sentence: the host rebuilds the notice each render.
  const refusal = notice?.level === "error" ? plainText(notice.message) : null;
  useEffect(() => {
    if (refusal !== null) placeFocus(pathRef.current);
  }, [refusal]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // A busy control keeps focus, so Enter still reaches the form.
    if (!isPending && !submitDisabled) onSubmit();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-cell">
      <div className="flex flex-col gap-inline">
        <PathField
          label={PATH_LABEL}
          placeholder="/path/to/harness or https://github.com/owner/repo"
          className="placeholder:text-gray-11"
          value={path}
          onChange={onPathChange}
          chooser={pathChooser}
          inputRef={pathRef}
          // An offer is not a malformed field: only an error marks it.
          invalid={notice?.level === "error"}
          describedBy={noticeId}
          autoComplete="off"
          spellCheck={false}
        />
        <Notice id={noticeId} trigger="user-action" notice={notice} />
      </div>

      <div className="flex flex-wrap gap-inline">
        <Button
          type="submit"
          // Steps down whenever the notice owns the primary action (#556).
          variant={notice?.action === undefined ? "primary" : "quiet"}
          busy={isPending}
          disabled={submitDisabled}
        >
          {isPending ? ACTIONS.connect.busy : CONNECT_HARNESS}
        </Button>
      </div>

      {isPending && isGitHubUrl(path) ? (
        // No honest percentage and nothing safe to cancel midway (#554).
        <StatusLine>{CLONE_WAIT}</StatusLine>
      ) : null}
    </form>
  );
}
