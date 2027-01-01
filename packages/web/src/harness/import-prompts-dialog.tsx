import { useId, useRef } from "react";
import {
  IMPORTED,
  importReportDescription,
  NOT_IMPORTED,
} from "../deploy-state/import-local-edits-copy";
import { Button } from "../ui/button";
import { IMPORT_PROMPTS } from "../ui/control-labels";
import { Dialog, dialogRun } from "../ui/dialog";
import { GroupedList } from "../ui/grouped-list";
import { Report } from "../ui/report";
import { SegmentedControl } from "../ui/segmented-control";
import { CHANGE_WORD } from "./change-words";
import { importChecklistRows } from "./import-checklist-rows";
import {
  CHOOSE_FILES,
  CHOOSE_FILES_FIRST,
  IMPORT_ANOTHER_PROMPT,
  IMPORT_PROMPTS_DESCRIPTION,
  importPromptsConfirm,
  importPromptsReportHeading,
  NO_PROMPT_QUALIFIES,
  NOTHING_CHECKED,
  PROMPT_FILES_HINT,
  PROMPT_FILES_LABEL,
  PROMPT_SOURCE_LABEL,
  PROMPT_SOURCES,
  promptFileProblem,
  REPLACE_OR_RENAME,
} from "./import-prompts-copy";
import { PastedPromptFields } from "./pasted-prompt-fields";
import type { ImportPromptsFlow } from "./use-import-prompts-flow";

// The chosen files or the pasted prompt as a checklist, then the Report in the
// same dialog. Presentational: the flow owns the reads, the checks and the
// request.
export function ImportPromptsDialog({
  source,
  switchSource,
  checklist,
  pasted,
  running,
  report,
  failure,
  chooseFiles,
  submit,
  startAnother,
  close,
}: ImportPromptsFlow) {
  const labelId = useId();
  const hintId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const { rows, checked, toggle } = checklist;
  const ready = (rows ?? []).filter((row) => row.refusal === null);
  const landed =
    report?.outcomes.filter((outcome) => outcome.imported).length ?? 0;
  const run = dialogRun({
    source:
      report === null
        ? {
            label: importPromptsConfirm(checked.size),
            verb: "import",
            tone: "primary",
            unavailable:
              rows === null
                ? CHOOSE_FILES_FIRST
                : ready.length === 0
                  ? NO_PROMPT_QUALIFIES
                  : checked.size === 0
                    ? source === "paste"
                      ? REPLACE_OR_RENAME
                      : NOTHING_CHECKED
                    : null,
            onRun: submit,
          }
        : null,
    running,
    outcome: report !== null && {
      label: IMPORT_ANOTHER_PROMPT,
      onRun: startAnother,
    },
  });

  return (
    <Dialog
      title={IMPORT_PROMPTS}
      version={null}
      announce={report !== null}
      description={
        report === null
          ? IMPORT_PROMPTS_DESCRIPTION
          : importReportDescription(
              importPromptsReportHeading(landed, report.outcomes.length),
              landed,
            )
      }
      {...run}
      failure={report === null ? (pasted.failure ?? failure) : null}
      // Every field states its own hint and its own refusal beside it.
      fieldsChanged={source === "paste" ? pasted.changed : rows !== null}
      band={
        report === null ? (
          source === "files" && rows !== null ? (
            <GroupedList
              groups={importChecklistRows(
                checklist,
                promptFileProblem,
                running,
              )}
              checklist={{
                checked,
                onToggle: toggle,
                isRunning: running,
                firstBox: null,
              }}
              live={null}
            />
          ) : null
        ) : (
          <Report
            bar={null}
            lead={null}
            stoppedHalfway={false}
            groups={[
              ...report.unsavedCategories,
              {
                tone: "failed",
                label: NOT_IMPORTED,
                landed: false,
                rows: report.outcomes.flatMap((outcome) =>
                  outcome.imported
                    ? []
                    : [
                        {
                          name: outcome.name,
                          problem: promptFileProblem(outcome.refusal),
                        },
                      ],
                ),
              },
              {
                tone: "good",
                label: IMPORTED,
                landed: true,
                rows: report.outcomes.flatMap((outcome) =>
                  outcome.imported
                    ? [
                        {
                          name: outcome.name,
                          change:
                            CHANGE_WORD[
                              outcome.mode === "update" ? "edit" : "addition"
                            ],
                        },
                      ]
                    : [],
                ),
              },
            ]}
          />
        )
      }
      below={null}
      onClose={close}
    >
      {report !== null ? null : (
        <>
          <SegmentedControl
            label={PROMPT_SOURCE_LABEL}
            segments={PROMPT_SOURCES}
            value={source}
            onChange={switchSource}
            className="self-start"
          />
          {source === "paste" ? (
            <PastedPromptFields pasted={pasted} disabled={running} />
          ) : (
            <div className="flex flex-col gap-tight">
              <span id={labelId} className="font-medium text-row">
                {PROMPT_FILES_LABEL}
              </span>
              <span id={hintId} className="font-ui text-gray-11 text-meta">
                {PROMPT_FILES_HINT}
              </span>
              <input
                ref={fileInput}
                type="file"
                accept=".md,.txt"
                multiple
                hidden
                onChange={(event) => {
                  const files = [...(event.currentTarget.files ?? [])];
                  // Cleared, so choosing the same files again reads them again.
                  event.currentTarget.value = "";
                  if (files.length > 0) void chooseFiles(files);
                }}
              />
              <Button
                type="button"
                variant="quiet"
                className="mt-tight self-start"
                aria-describedby={`${labelId} ${hintId}`}
                disabled={running}
                onClick={() => fileInput.current?.click()}
              >
                {CHOOSE_FILES}
              </Button>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
