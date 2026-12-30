import { type ReactNode, useState } from "react";
import {
  connectErrorCode,
  scaffoldOfferPath,
} from "../inventory/connect-error-message";
import {
  connectNotice,
  scaffoldNotice,
  scaffoldOfferExtras,
} from "../inventory/connect-notice";
import {
  type ConnectResponse,
  useConnectInventory,
} from "../inventory/use-connect-inventory";
import { useScaffoldHarness } from "../inventory/use-scaffold-harness";
import { useFolderChooser } from "../ui/use-folder-chooser";
import { ConnectForm } from "./connect-form";

// Supply renderSuccess for an in-place confirmation; omit it to rely on
// onSuccess alone.
type ConnectFlowProps = {
  onSuccess?: (result: ConnectResponse) => void;
  renderSuccess?: (result: ConnectResponse) => ReactNode;
};

export function ConnectFlow({ onSuccess, renderSuccess }: ConnectFlowProps) {
  const connect = useConnectInventory();
  const scaffold = useScaffoldHarness();
  const pathChooser = useFolderChooser();
  const [path, setPath] = useState("");

  function handleSubmit() {
    scaffold.reset();
    connect.mutate({ path }, { onSuccess: (result) => onSuccess?.(result) });
  }

  const succeeded = scaffold.isSuccess ? scaffold.data : connect.data;
  if (succeeded && renderSuccess) return renderSuccess(succeeded);

  // A failed scaffold replaces the offer with what went wrong; the field stays
  // editable so another path can be submitted.
  const offerPath = scaffold.error ? null : scaffoldOfferPath(connect.error);

  const notice =
    scaffoldNotice(scaffold.error) ??
    connectNotice(
      connect.error,
      offerPath
        ? scaffoldOfferExtras(offerPath, {
            pending: scaffold.isPending,
            onAccept: () =>
              scaffold.mutate(offerPath, {
                onSuccess: (result) => onSuccess?.(result),
              }),
          })
        : connectErrorCode(connect.error) === "no-usable-origin" &&
            pathChooser.available
          ? {
              action: {
                label: "Choose another clone",
                onClick: () => pathChooser.browse(path, setPath),
              },
            }
          : {},
    );

  return (
    <ConnectForm
      path={path}
      onPathChange={setPath}
      pathChooser={pathChooser}
      notice={notice}
      onSubmit={handleSubmit}
      isPending={connect.isPending}
      submitDisabled={scaffold.isPending}
    />
  );
}
