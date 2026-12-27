export function sourceFiles(
  root: string,
  scan: { under: string[]; match: (file: string) => boolean },
): { file: string; text: string }[];
