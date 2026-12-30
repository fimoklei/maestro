export function hasErrnoCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

export function isBusy(error: unknown): boolean {
  return ["EPERM", "EACCES", "EBUSY"].some((code) => hasErrnoCode(error, code));
}
