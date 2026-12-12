import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  factOnGitHub,
  GITHUB_COLUMN,
  originNotRead,
  pullRequestLinkName,
  VIEW_REPOSITORY_ON_GITHUB,
  viewOnGitHub,
} from "./github-link-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["GitHub column", GITHUB_COLUMN],
  ["View on GitHub", viewOnGitHub("tdd")],
  ["Fact on GitHub", factOnGitHub("v2.0.0")],
  ["Pull request link name", pullRequestLinkName(45)],
  ["View repository on GitHub", VIEW_REPOSITORY_ON_GITHUB],
  ["Origin not read", originNotRead("Skills")],
];

describe("GitHub link copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
