import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { ConfigUnreachableNotice } from "../inventory/config-unreachable-notice";
import { LOADING_INVENTORY_CONNECTION } from "../inventory/inventory-copy";
import { useInventoryConfig } from "../inventory/use-inventory";

// A configured user deep-linking to /welcome bounces out even while pending,
// or WelcomeView flashes before the redirect runs (#96).
const GATE_PATH = "/welcome";

function isGateRoute(pathname: string): boolean {
  return pathname === GATE_PATH || pathname.startsWith(`${GATE_PATH}/`);
}

export function FirstRunGate() {
  const { pathname } = useLocation();
  const config = useInventoryConfig();
  const [retried, setRetried] = useState(false);
  // Both read false while pending, so the gate renders its normal shape until
  // the config is known. `configured` also steers a configured user off a
  // deep link to the connect gate (#96).
  const firstRun = config.isSuccess && config.data.inventoryPath === null;
  const configured = config.isSuccess && config.data.inventoryPath !== null;

  if (firstRun && !isGateRoute(pathname)) {
    return <Navigate to={GATE_PATH} replace />;
  }

  if (pathname === GATE_PATH) {
    if (configured) {
      return <Navigate to="/" replace />;
    }
    if (config.isError) {
      // Without this, a failed query sits on the loading line forever (#103).
      return (
        <ConfigUnreachableNotice
          trigger={retried ? "reread" : "load"}
          onRetry={() => {
            setRetried(true);
            void config.refetch();
          }}
        />
      );
    }
    if (!firstRun) {
      return <p className="sr-only">{LOADING_INVENTORY_CONNECTION}</p>;
    }
  }

  return <Outlet />;
}
