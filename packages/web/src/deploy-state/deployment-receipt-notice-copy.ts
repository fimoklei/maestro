import { HttpError } from "../api/http";
import type { NoticeCopy } from "../ui/notice";
import { machine, phrase } from "../ui/phrase";
import { REASON } from "./reason-copy";

const FOLDER = "~/.apm/deployment-receipts";

const FOLDER_RECREATED =
  "apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.";

export const receiptFallback = (
  outcome: string | undefined,
  again: string,
): Omit<NoticeCopy, "label" | "message"> & { message: string } => ({
  wholeRun: outcome,
  message: `Move the file that names this target's folder as root out of ${FOLDER}, ${again}`,
  detail: FOLDER_RECREATED,
});

export function receiptNotice(
  file: string | undefined,
  outcome: string | undefined,
  again: string,
): NoticeCopy {
  const notice = {
    label: REASON["deployment-receipt-refused"],
    ...receiptFallback(outcome, again),
  };
  return file === undefined
    ? notice
    : {
        ...notice,
        message: phrase`Move ${machine(file)} out of ${machine(FOLDER)}, ${again}`,
      };
}

export function receiptOf(error: unknown): string | undefined {
  if (
    !(error instanceof HttpError) ||
    typeof error.body !== "object" ||
    error.body === null
  ) {
    return undefined;
  }
  const file: unknown = Reflect.get(error.body, "deploymentReceipt");
  return typeof file === "string" ? file : undefined;
}
