import type { ReactNode } from "react";
import { Panel } from "../ui/panel";

// A Settings page (#995): the panel with band 1 only, holding one centred
// column of sections at most 640px wide.
export function SettingsPanel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Panel title={title} action={action}>
      <div className="mx-auto flex max-w-column flex-col gap-section px-cell py-panel sidebar:px-panel sidebar:py-page">
        {children}
      </div>
    </Panel>
  );
}
