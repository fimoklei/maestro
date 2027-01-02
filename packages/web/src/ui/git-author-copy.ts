import type { NoticeCopy } from "./notice";
import { machine, type Phrase, phrase } from "./phrase";

const SET_NAME = 'git config --global user.name "Your Name"';
const SET_EMAIL = 'git config --global user.email "you@example.com"';

export const gitAuthorNotSet = (again: string) =>
  ({
    level: "error",
    label: "Git author not set",
    message: phrase`Run ${machine(SET_NAME)} and ${machine(SET_EMAIL)}, then ${again}`,
  }) as const satisfies NoticeCopy & { level: "error"; message: Phrase };
