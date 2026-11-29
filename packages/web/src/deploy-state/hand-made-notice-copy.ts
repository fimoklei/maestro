import { HttpError } from "../api/http";
import { REMOVE_SKILL } from "../ui/control-labels";
import type { NoticeCopy } from "../ui/notice";
import { machine, machineList, phrase } from "../ui/phrase";
import { REASON } from "./reason-copy";
import { UPDATE_AGAIN } from "./update-target-copy";

export type HandMadeWrite = "deploy" | "update" | "remove";

const MATCHED: Record<HandMadeWrite, { one: string; many: string }> = {
  deploy: {
    one: "a skill this deploy installs",
    many: "skills this deploy installs",
  },
  update: { one: "a deployed skill", many: "deployed skills" },
  remove: {
    one: "a skill that stays on this target",
    many: "skills that stay on this target",
  },
};

const REINSTALLS: Record<HandMadeWrite, string | undefined> = {
  deploy:
    "Deploying a skill also reinstalls every skill already on this target, so a folder named after any of them blocks the deploy.",
  update: undefined,
  remove:
    "Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.",
};

const LABEL = REASON["hand-made-skill-folder"];

export const WRITE_REFUSAL_STEPS: Record<
  HandMadeWrite,
  readonly [outcome: string, again: string]
> = {
  deploy: ["Nothing was deployed.", "then deploy again."],
  update: ["Nothing was written.", UPDATE_AGAIN],
  remove: ["Nothing was removed.", `then select ${REMOVE_SKILL} again.`],
};

const detailOf = (write: HandMadeWrite) => {
  const detail = REINSTALLS[write];
  return detail === undefined ? {} : { detail };
};

export function handMadeFallback(
  write: HandMadeWrite,
  outcome: string,
  again: string,
): { message: string; detail?: string } {
  return {
    message: `${outcome} A folder that Maestro didn't put in your tools' skills folders has the same name as ${MATCHED[write].one}. Give it a unique name or move it out of those folders, ${again}`,
    ...detailOf(write),
  };
}

export function handMadeNotice(
  write: HandMadeWrite,
  folders: readonly string[] | undefined,
  outcome: string,
  again: string,
): NoticeCopy {
  const [only, ...rest] = folders ?? [];
  if (only === undefined) {
    return { label: LABEL, ...handMadeFallback(write, outcome, again) };
  }
  return {
    label: LABEL,
    message:
      rest.length === 0
        ? phrase`${outcome} The folder ${machine(only)} has the same name as ${MATCHED[write].one}, but Maestro didn't put it there. Give it a unique name or move it out of your tools' skills folders, ${again}`
        : phrase`${outcome} The folders ${machineList([only, ...rest])} have the same names as ${MATCHED[write].many}, but Maestro didn't put them there. Give each folder a unique name or move it out of your tools' skills folders, ${again}`,
    ...detailOf(write),
  };
}

export function handMadeOf(error: unknown): readonly string[] | undefined {
  if (
    !(error instanceof HttpError) ||
    typeof error.body !== "object" ||
    error.body === null
  ) {
    return undefined;
  }
  const handMade: unknown = Reflect.get(error.body, "handMade");
  return Array.isArray(handMade) &&
    handMade.length > 0 &&
    handMade.every((path) => typeof path === "string")
    ? handMade
    : undefined;
}

export function withHandMade(
  notice: NoticeCopy,
  error: unknown,
  write: HandMadeWrite,
): NoticeCopy {
  return error instanceof HttpError && error.code === "hand-made-skill-folder"
    ? handMadeNotice(write, handMadeOf(error), ...WRITE_REFUSAL_STEPS[write])
    : notice;
}
