import { textToLf } from "../filesystem/line-endings";
import {
  type FileContent,
  type SkillFiles,
  type SkillTree,
  skillFiles,
} from "./skill-content";

export type Landing = {
  bytes: (path: string, copy: Buffer) => Buffer;
  files: (copy: SkillFiles) => SkillFiles;
};

const landingWhere = (keepsBytes: (path: string) => boolean): Landing => ({
  bytes: (path, copy) => (keepsBytes(path) ? copy : textToLf(copy)),
  files: (copy) =>
    skillFiles(
      [...copy.files].map(([path, content]) => [
        path,
        keepsBytes(path) ? content : inLfOnly(content),
      ]),
    ),
});

const inLfOnly = ({ inLf }: FileContent): FileContent => ({
  exact: inLf,
  inLf,
});

export const newSkillLanding: Landing = landingWhere(() => false);

export const unreadableSkillLanding: Landing = landingWhere(() => true);

export const heldSkillLanding = (
  working: SkillFiles,
  stored: SkillTree,
): Landing =>
  landingWhere((path) => {
    const held = working.files.get(path);
    const inGit = stored.files.get(path);
    return (
      held !== undefined &&
      inGit !== undefined &&
      held.exact !== held.inLf &&
      inGit !== held.inLf
    );
  });
