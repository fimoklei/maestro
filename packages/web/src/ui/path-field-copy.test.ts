import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { chooserNotice } from "./path-field-copy";

const refusal = (code: string) => new HttpError(409, "unused", code);

const CODES = ["chooser-failed", "chooser-busy", "chooser-unavailable"];

const notice = (error: unknown) => {
  const shown = chooserNotice(error);
  if (shown === null) throw new Error("Expected a chooser notice");
  return shown;
};

const CATALOGUE: readonly CopyExample[] = [
  ...CODES.map(
    (code): CopyExample => [
      `Folder chooser notice · ${code}`,
      notice(refusal(code)),
    ],
  ),
  [
    "Folder chooser notice · failure no code covers",
    notice(new TypeError("fetch failed")),
  ],
];

describe("folder chooser notices", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("states every chooser failure as an error", () => {
    for (const error of [
      ...CODES.map(refusal),
      new TypeError("fetch failed"),
    ]) {
      expect(chooserNotice(error)?.level).toBe("error");
    }
  });

  it("says nothing without a failure", () => {
    expect(chooserNotice(null)).toBeNull();
  });
});
