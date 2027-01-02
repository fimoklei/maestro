import { type ReactNode, useId } from "react";

// A Settings section (#995): a heading with an optional action on its right,
// then its rows in one bordered list.

type SettingsSectionHeading =
  | {
      title: string;
      label?: undefined;
      /** The controls beside the heading, acting on the rows below it. */
      action?: ReactNode;
      /** One sentence under the heading. */
      description?: string;
    }
  | {
      title?: undefined;
      label: string;
      action?: undefined;
      description?: undefined;
    };

export type SettingsSectionProps = SettingsSectionHeading & {
  /** The rows are a list, named as the section is. */
  list?: boolean;
  /** The rows are being read again. */
  busy?: boolean;
  /** A notice about the section, between its heading and its rows. */
  notice?: ReactNode;
  /** `SettingsRow`s; a section without rows draws no list. */
  children?: ReactNode;
  footnote?: string;
};

const ROWS = "flex flex-col overflow-hidden rounded-control border border-edge";

export function SettingsSection({
  title,
  label,
  action,
  description,
  list = false,
  busy = false,
  notice,
  children,
  footnote,
}: SettingsSectionProps) {
  const headingId = useId();
  const name =
    title === undefined
      ? { "aria-label": label }
      : { "aria-labelledby": headingId };
  return (
    <section
      {...name}
      aria-busy={busy || undefined}
      className="flex flex-col gap-inline"
    >
      {title === undefined ? null : (
        <div className="flex min-h-control items-start gap-inline">
          <div className="flex min-h-control grow flex-col justify-center gap-tight">
            <h2
              id={headingId}
              className="m-0 font-semibold font-ui text-gray-12 text-heading tracking-heading"
            >
              {title}
            </h2>
            {description === undefined ? null : (
              <p className="m-0 font-ui text-gray-11 text-meta">
                {description}
              </p>
            )}
          </div>
          {action}
        </div>
      )}
      {notice}
      {children === undefined ? null : list ? (
        <ul {...name} className={`m-0 list-none p-0 ${ROWS}`}>
          {children}
        </ul>
      ) : (
        <div className={ROWS}>{children}</div>
      )}
      {footnote === undefined ? null : (
        <p className="m-0 font-ui text-gray-11 text-meta">{footnote}</p>
      )}
    </section>
  );
}
