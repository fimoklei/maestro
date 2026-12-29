export interface BrowserSession {
  session: string;
  browse: (...args: string[]) => string;
  browseWithInput: (input: string, ...args: string[]) => string;
}

export function browserSession(purpose?: string): BrowserSession;

export function browserFailure(failure: unknown): string;

export function requireCockpit(): Promise<string>;

export function runBrowserCheck(
  tag: string,
  session: BrowserSession,
  task: (
    check: Pick<BrowserSession, "session" | "browse"> & {
      fail: (message: string) => never;
    },
  ) => void | Promise<void>,
): Promise<void>;
