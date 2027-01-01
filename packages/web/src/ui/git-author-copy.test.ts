import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { machineValues } from "../test-utils";
import { gitAuthorNotSet } from "./git-author-copy";

const NOTICE = gitAuthorNotSet("select Propose change again.");

const CATALOGUE: readonly CopyExample[] = [["Git author not set", NOTICE]];

describe("Git author copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("gives each command as a machine value, ready to paste", () => {
    expect(machineValues(NOTICE.message)).toEqual([
      'git config --global user.name "Your Name"',
      'git config --global user.email "you@example.com"',
    ]);
  });
});
