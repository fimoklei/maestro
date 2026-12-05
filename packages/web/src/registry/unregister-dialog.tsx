import { Dialog } from "../ui/dialog";
import type { NoticeContent } from "../ui/notice";
import {
  UNREGISTER_REPOSITORY,
  UNREGISTER_WHAT_STOPS,
  unregisterTitle,
} from "./repositories-copy";

// What stops, as the description. The host owns the mutation.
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
      describedBy={null}
      fieldsChanged={false}
      band={null}
      below={null}
      onClose={onClose}
    >
      {null}
    </Dialog>
  );
}
