import type { ReactNode } from "react";

// A version, tag, path, ref or hash: set in Geist Mono and kept out of page translation.
export function MachineValue({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono" translate="no">
      {children}
    </span>
  );
}
