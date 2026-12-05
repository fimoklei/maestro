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
  update: ["Nothing was changed.", UPDATE_AGAIN],
  remove: ["Nothing was removed.", `then select ${REMOVE_SKILL} again.`],
};

const detailOf = (write: HandMadeWrite, many: boolean): string => {
  const matched = many
    ? `Maestro didn't create these folders, and they have the same names as ${MATCHED[write].many}.`
    : `Maestro didn't create this folder, and it has the same name as ${MATCHED[write].one}.`;
  const reinstalls = REINSTALLS[write];
  return reinstalls === undefined ? matched : `${matched} ${reinstalls}`;
};

export function handMadeFallback(
  write: HandMadeWrite,
  outcome: string,
  again: string,
): { message: string; detail: string } {
  return {
    message: `${outcome} Rename or move the folder that has the skill's name in your tools' skills folders, ${again}`,
    detail: detailOf(write, false),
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
        ? phrase`${outcome} Rename or move the folder ${machine(only)}, ${again}`
        : phrase`${outcome} Rename or move the folders ${machineList([only, ...rest])}, ${again}`,
    detail: detailOf(write, rest.length > 0),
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
