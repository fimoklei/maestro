import { HttpError } from "../api/http";
import { REMOVE_SKILL } from "../ui/control-labels";
import type { NoticeCopy } from "../ui/notice";
import { machine, machineList, phrase } from "../ui/phrase";
import { REASON } from "./reason-copy";
import { UPDATE_AGAIN } from "./update-target-copy";

export type HandMadeWrite = "deploy" | "update" | "remove";

const REINSTALLS =
  "Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.";

const WHOLE_DEPLOY_STOPPED =
  "A deploy reinstalls every skill on this target, so a folder with the same name as a skill blocks the whole deploy.";

const LABEL = REASON["hand-made-skill-folder"];

export const WRITE_REFUSAL_STEPS: Record<
  HandMadeWrite,
  readonly [outcome: string, again: string]
> = {
  deploy: ["Nothing was deployed.", "then deploy again."],
  update: ["Nothing was changed.", UPDATE_AGAIN],
  remove: ["Nothing was removed.", `then select ${REMOVE_SKILL} again.`],
};

const removalDetail = (many: boolean): string =>
  many
    ? `Maestro didn't create these folders, and they have the same names as skills that stay on this target. ${REINSTALLS}`
    : `Maestro didn't create this folder, and it has the same name as a skill that stays on this target. ${REINSTALLS}`;

const folderName = (path: string) => path.split(/[\\/]/).at(-1);

const deployDetail = (
  folders: readonly string[],
  refused: readonly string[],
): string | undefined => {
  const [skill, ...others] = refused;
  const onlyThisSkill =
    others.length === 0 && folders.every((path) => folderName(path) === skill);
  return onlyThisSkill ? undefined : WHOLE_DEPLOY_STOPPED;
};

export function handMadeFallback(
  write: HandMadeWrite,
  outcome: string | undefined,
  again: string,
): Omit<NoticeCopy, "label" | "message"> & { message: string } {
  return {
    wholeRun: outcome,
    message: `Rename or move the folder that has the skill's name in your tools' skills folders, ${again}`,
    ...(write === "remove" ? { detail: removalDetail(false) } : {}),
  };
}

export function handMadeNotice(
  write: HandMadeWrite,
  folders: readonly string[] | undefined,
  refused: readonly string[],
  outcome: string | undefined,
  again: string,
): NoticeCopy {
  const [only, ...rest] = folders ?? [];
  if (only === undefined) {
    return { label: LABEL, ...handMadeFallback(write, outcome, again) };
  }
  return {
    label: LABEL,
    wholeRun: outcome,
    message:
      rest.length === 0
        ? phrase`Rename or move the folder ${machine(only)}, ${again}`
        : phrase`Rename or move the folders ${machineList([only, ...rest])}, ${again}`,
    ...(write === "deploy"
      ? { detail: deployDetail([only, ...rest], refused) }
      : {}),
    ...(write === "remove" ? { detail: removalDetail(rest.length > 0) } : {}),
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
