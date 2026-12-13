import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  BACK_TO_APP,
  CHANGE_LOCATION,
  CHANGE_LOCATION_SENTENCE,
  CHANGE_LOCATION_STEP,
  CONNECTED_HARNESS,
  FOLDER_HINT,
  FOLDER_LABEL,
  GITHUB_NOT_READ,
  GITHUB_REPOSITORY,
  INTERFACE_THEME,
  INTERFACE_THEME_LABELS,
  INTERFACE_THEME_SENTENCE,
  LATEST_RELEASE,
  LOCAL_CLONE,
  LOCATION,
  PERSONAL,
  SET_LOCATION,
  SETTINGS,
  setLocationMessage,
  THEME,
} from "./settings-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Settings", SETTINGS],
  ["Back to app", BACK_TO_APP],
  ["Personal group heading", PERSONAL],
  ["Connected Harness section", CONNECTED_HARNESS],
  ["Local clone fact", LOCAL_CLONE],
  ["GitHub repository fact", GITHUB_REPOSITORY],
  ["GitHub repository not read", GITHUB_NOT_READ],
  ["Latest release fact", LATEST_RELEASE],
  ["Location section", LOCATION],
  ["Change Harness location button", CHANGE_LOCATION],
  ["Change Harness location step", CHANGE_LOCATION_STEP],
  ["Change Harness location sentence", CHANGE_LOCATION_SENTENCE],
  ["Set Harness location title", SET_LOCATION],
  ["Folder field label", FOLDER_LABEL],
  ["Folder field hint", FOLDER_HINT],
  ...(["missing", "not-an-inventory"] as const).map(
    (code): CopyExample => [
      `Folder refusal · ${code}`,
      setLocationMessage(code) ?? "",
    ],
  ),
  ["Theme section", THEME],
  ["Interface theme row", INTERFACE_THEME],
  ["Interface theme sentence", INTERFACE_THEME_SENTENCE],
  ...Object.entries(INTERFACE_THEME_LABELS).map(
    ([theme, label]): CopyExample => [`Interface theme · ${theme}`, label],
  ),
];

describe("Settings copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("leaves every other refusal of the folder field to the connect gate", () => {
    expect(setLocationMessage("scaffoldable")).toBeUndefined();
    expect(setLocationMessage(null)).toBeUndefined();
  });
});
