import type { PrimitiveRef } from "@maestro/core";
import { useQuery } from "@tanstack/react-query";
import type { WithdrawTarget } from "./harness-dialogs";
import { harnessChecks, proposalTargetOf } from "./use-harness";
import type { useHarnessPresses } from "./use-harness-presses";
import { type WithdrawCheck, WithdrawDialog } from "./withdraw-dialog";

type HostProps = {
  target: WithdrawTarget;
  write: ReturnType<typeof useHarnessPresses>["proposalWrite"];
  onClose: () => void;
};

// The categories list is built from the config, never the clone, so its
// withdrawal loses no file and checks none.
export function WithdrawDialogHost(props: HostProps) {
  const { type, name } = props.target;
  return type === "categories" ? (
    <Confirm
      {...props}
      check={{ kind: "read", files: [], effect: "unchanged" }}
    />
  ) : (
    <CheckedWithdrawDialog {...props} primitive={{ type, name }} />
  );
}

// Reads what the withdrawal would do while the confirmation stands.
function CheckedWithdrawDialog({
  primitive,
  ...props
}: HostProps & { primitive: PrimitiveRef }) {
  const check = useQuery(harnessChecks.withdraw(primitive));
  return (
    <Confirm
      {...props}
      check={
        check.isPending
          ? { kind: "checking" }
          : check.isError
            ? { kind: "failed" }
            : { kind: "read", ...check.data }
      }
    />
  );
}

function Confirm({
  target,
  write,
  onClose,
  check,
}: HostProps & { check: WithdrawCheck }) {
  return (
    <WithdrawDialog
      type={target.type}
      name={target.name}
      branch={target.branch}
      number={target.number}
      check={check}
      onClose={onClose}
      onConfirm={() => {
        if (check.kind !== "read") {
          return;
        }
        write.run(
          {
            action: "withdraw",
            ...proposalTargetOf(target),
            number: target.number,
            ...(target.type === "categories" ? {} : { effect: check.effect }),
          },
          { onSuccess: onClose },
        );
      }}
      withdrawing={write.phase === "running"}
      withdrawError={write.failure}
    />
  );
}
