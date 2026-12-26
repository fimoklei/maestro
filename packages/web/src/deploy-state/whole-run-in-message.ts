import type { NoticeCopy } from "../ui/notice";
import { phrase } from "../ui/phrase";

export function wholeRunInMessage({
  wholeRun,
  ...notice
}: NoticeCopy): NoticeCopy {
  return wholeRun === undefined
    ? notice
    : { ...notice, message: phrase`${wholeRun} ${notice.message}` };
}
