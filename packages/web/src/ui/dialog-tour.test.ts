import { describe, expect, it } from "vitest";
import { DIALOG_TOUR } from "../../../../scripts/smoke-dialogs.mjs";
import {
  COPY_FROM_HARNESS,
  DELETE_CATEGORY,
  RENAME_CATEGORY,
} from "../categories/categories-copy";
import { PROPOSE_CHANGES } from "../harness/propose-batch-copy";
import { CHANGE_LOCATION } from "../settings/settings-copy";
import { DEPLOY_SKILLS, removeFromAllLabel } from "../skills/skills-copy";
import { ADD_CATEGORY } from "./category-menu-copy";
import {
  CREATE_PULL_REQUEST,
  CREATE_RELEASE,
  DELETE_SKILL,
  EDIT_PROMPT,
  IMPORT,
  IMPORT_LOCAL_EDITS,
  IMPORT_PROMPTS,
  IMPORT_SKILLS,
  REGISTER_REPOSITORY,
  REMOVE_SKILL,
  UNREGISTER,
  UPDATE_TARGET,
} from "./control-labels";
import { rowActionsLabel } from "./row-menu-copy";

const CONTROL_LABELS = new Set([
  ADD_CATEGORY,
  CHANGE_LOCATION,
  COPY_FROM_HARNESS,
  CREATE_PULL_REQUEST,
  CREATE_RELEASE,
  DELETE_CATEGORY,
  DELETE_SKILL,
  DEPLOY_SKILLS,
  EDIT_PROMPT,
  IMPORT,
  IMPORT_LOCAL_EDITS,
  IMPORT_PROMPTS,
  IMPORT_SKILLS,
  PROPOSE_CHANGES,
  REGISTER_REPOSITORY,
  removeFromAllLabel(4),
  REMOVE_SKILL,
  RENAME_CATEGORY,
  UNREGISTER,
  UPDATE_TARGET,
]);

describe("the dialog tour", () => {
  it("opens every dialog through a control the copy modules name", () => {
    for (const { dialog, steps } of DIALOG_TOUR) {
      const control = steps.at(-1);
      if (control === undefined) throw new Error(`${dialog} has no steps`);
      expect(
        control.exact === false
          ? [...CONTROL_LABELS].some((label) => label.startsWith(control.name))
          : CONTROL_LABELS.has(control.name),
        `${dialog}: ${control.name}`,
      ).toBe(true);
    }
  });

  it("names each row menu by the row it acts on", () => {
    const menus = DIALOG_TOUR.flatMap(({ steps }) =>
      steps.filter(({ name }) => name.startsWith("Actions for ")),
    );
    expect(menus.length).toBeGreaterThan(0);
    for (const { name } of menus)
      expect(name).toBe(rowActionsLabel(name.slice("Actions for ".length)));
  });
});
