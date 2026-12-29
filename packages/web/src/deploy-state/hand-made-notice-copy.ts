import { HttpError } from "../api/http";
import { REMOVE_SKILL } from "../ui/control-labels";
import type { NoticeCopy } from "../ui/notice";
import { machine, machineList, phrase } from "../ui/phrase";
import { REASON } from "./reason-copy";
import { UPDATE_AGAIN } from "./update-target-copy";
import { wholeRunInMessage } from "./whole-run-in-message";

export type HandMadeWrite = "deploy" | "update" | "remove";

type InstalledWrite = Exclude<HandMadeWrite, "deploy">;

const MATCHED: Record<InstalledWrite, { one: string; many: string }> = {
  update: { one: "a deployed skill", many: "deployed skills" },
  remove: {
    one: "a skill that stays on this target",
    many: "skills that stay on this target",
  },
};

const REINSTALLS: Record<InstalledWrite, string | undefined> = {
  update: undefined,
  remove:
    "Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.",
};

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

const detailOf = (write: InstalledWrite, many: boolean): string => {
  const matched = many
    ? `Maestro didn't create these folders, and they have the same names as ${MATCHED[write].many}.`
    : `Maestro didn't create this folder, and it has the same name as ${MATCHED[write].one}.`;
  const reinstalls = REINSTALLS[write];
  return reinstalls === undefined ? matched : `${matched} ${reinstalls}`;
};

const folderName = (path: string) => path.split(/[\\/]/).at(-1);

const deployDetail = (
  folders: readonly string[],
  refused: readonly string[],
): string => {
  const [skill, ...others] = refused;
  const onlyThisSkill =
    others.length === 0 && folders.every((path) => folderName(path) === skill);
  if (!onlyThisSkill) return WHOLE_DEPLOY_STOPPED;
  return folders.length === 1
    ? "This folder has the same name as the skill."
    : "These folders have the same name as the skill.";
};

export function handMadeFallback(
  write: HandMadeWrite,
  outcome: string,
  again: string,
): Omit<NoticeCopy, "label" | "message"> & { message: string } {
  return {
    wholeRun: outcome,
    message: `Rename or move the folder that has the skill's name in your tools' skills folders, ${again}`,
    ...(write === "deploy" ? {} : { detail: detailOf(write, false) }),
  };
}

export function handMadeNotice(
  write: HandMadeWrite,
  folders: readonly string[] | undefined,
  refused: readonly string[],
  outcome: string,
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
    detail:
      write === "deploy"
        ? deployDetail([only, ...rest], refused)
        : detailOf(write, rest.length > 0),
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
  write: InstalledWrite,
): NoticeCopy {
  return error instanceof HttpError && error.code === "hand-made-skill-folder"
    ? wholeRunInMessage(
        handMadeNotice(
          write,
          handMadeOf(error),
          [],
          ...WRITE_REFUSAL_STEPS[write],
        ),
      )
    : notice;
}
