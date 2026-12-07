import type { ReactNode } from "react";
import { ActionsMenu } from "../ui/actions-menu";
import { IMPORT, IMPORT_PROMPTS, IMPORT_SKILLS } from "../ui/control-labels";
import type { HarnessDialogPayloads } from "./harness-dialogs";

type ImportDialog = Extract<
  keyof HarnessDialogPayloads,
  "import-skills" | "import-prompts"
>;

export function ImportMenu({
  trigger,
  onOpen,
}: {
  trigger: ReactNode;
  onOpen: (dialog: ImportDialog) => void;
}) {
  return (
    <ActionsMenu
      label={IMPORT}
      trigger={trigger}
      items={[
        { label: IMPORT_SKILLS, onSelect: () => onOpen("import-skills") },
        { label: IMPORT_PROMPTS, onSelect: () => onOpen("import-prompts") },
      ]}
    />
  );
}
