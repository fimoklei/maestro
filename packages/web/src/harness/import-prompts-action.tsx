import type { ScreenWrites, WriteResult } from "../ui/use-write-action";
import { ImportPromptsDialog } from "./import-prompts-dialog";
import { useImportPromptsFlow } from "./use-import-prompts-flow";

// Import prompts, mounted only while its dialog stands.
export function ImportPromptsAction(props: {
  writes: ScreenWrites;
  onImported: (name: string, written: WriteResult) => void;
  onClose: () => void;
}) {
  return <ImportPromptsDialog {...useImportPromptsFlow(props)} />;
}
