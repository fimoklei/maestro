import { useQuery } from "@tanstack/react-query";
import { DiscardDialog } from "./discard-dialog";
import type { DiscardTarget } from "./harness-dialogs";
import { discardNotice } from "./notice-copy";
import { harnessChecks } from "./use-harness";
import type { useHarnessPresses } from "./use-harness-presses";

export function DiscardDialogHost({
  target,
  write,
  onClose,
}: {
  target: DiscardTarget;
  write: ReturnType<typeof useHarnessPresses>["discardWrite"];
  onClose: () => void;
}) {
  const { type, name, path, seenRemoteTree } = target;
  const check = useQuery(harnessChecks.discard({ type, name }));
  const refused = check.isError
    ? discardNotice(check.error, { type, name })
    : null;
  return (
    <DiscardDialog
      type={type}
      name={name}
      path={path}
      check={
        refused !== null
          ? { kind: "refused", notice: refused }
          : check.data === undefined
            ? { kind: "checking" }
            : { kind: "read", effect: check.data.effect }
      }
      onClose={onClose}
      onConfirm={() =>
        check.data !== undefined &&
        write.run(
          { type, name, seenRemoteTree, effect: check.data.effect },
          { onSuccess: onClose },
        )
      }
      discarding={write.phase === "running"}
      discardError={write.failure}
    />
  );
}
