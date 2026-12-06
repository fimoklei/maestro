import { Dialog } from "../ui/dialog";
import type { NoticeContent } from "../ui/notice";
import {
  UNREGISTER_REPOSITORY,
  UNREGISTER_WHAT_STOPS,
  unregisterTitle,
} from "./repositories-copy";

export function UnregisterDialog({
  name,
  phase,
  failure,
  onConfirm,
  onClose,
}: {
  name: string;
  phase: "idle" | "running";
  failure: NoticeContent | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      title={unregisterTitle(name)}
      version={null}
      announce={false}
      description={UNREGISTER_WHAT_STOPS}
      phase={phase}
      action={{
        label: UNREGISTER_REPOSITORY,
        verb: "unregister",
        tone: "danger",
        unavailable: null,
        onRun: onConfirm,
      }}
      failure={failure}
      fieldsChanged={false}
      band={null}
      below={null}
      onClose={onClose}
    >
      {null}
    </Dialog>
  );
}
