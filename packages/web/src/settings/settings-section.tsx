import { type ReactNode, useId } from "react";

export interface SettingsSectionProps {
  title: string;
  action?: ReactNode;
  description?: string;
  list?: boolean;
  listLabel?: string;
  /** The rows are being read again. */
  busy?: boolean;
  /** A notice about the section, between its heading and its rows. */
  notice?: ReactNode;
  /** `SettingsRow`s; a section without rows draws no list. */
  children?: ReactNode;
}

const ROWS = "flex flex-col overflow-hidden rounded-control border border-edge";

export function SettingsSection({
  title,
  action,
  description,
  list = false,
  listLabel,
  busy = false,
  notice,
  children,
}: SettingsSectionProps) {
  const headingId = useId();
  const listName =
    listLabel === undefined
      ? { "aria-labelledby": headingId }
      : { "aria-label": listLabel };
  return (
    <section
      aria-labelledby={headingId}
      aria-busy={busy || undefined}
      className="flex flex-col gap-inline"
    >
      <div className="flex min-h-control items-start gap-inline">
        <div className="flex min-h-control grow flex-col justify-center gap-tight">
          <h2
            id={headingId}
            className="m-0 font-semibold font-ui text-gray-12 text-heading tracking-heading"
          >
            {title}
          </h2>
          {description === undefined ? null : (
            <p className="m-0 font-ui text-gray-11 text-meta">{description}</p>
          )}
        </div>
        {action}
      </div>
      {notice}
      {children === undefined ? null : list ? (
        <ul {...listName} className={`m-0 list-none p-0 ${ROWS}`}>
          {children}
        </ul>
      ) : (
        <div className={ROWS}>{children}</div>
      )}
    </section>
  );
}
