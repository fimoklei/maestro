export function inComparableCase(
  path: string,
  platform: NodeJS.Platform,
): string {
  return platform === "win32" ? path.toLowerCase() : path;
}
