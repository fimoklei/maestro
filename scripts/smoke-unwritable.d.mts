export function whileUnwritable(
  dir: string,
  act: () => Promise<void> | void,
): Promise<void>;
