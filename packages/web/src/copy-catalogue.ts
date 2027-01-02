import { expect } from "vitest";
import type { NoticeWords } from "./ui/notice";
import { type Copy, plainText } from "./ui/phrase";

type CatalogueNotice = NoticeWords & { items?: readonly Copy[] };

export type CopyExample = readonly [
  label: string,
  shown: Copy | readonly Copy[] | CatalogueNotice,
];

const isNotice = (shown: CopyExample[1]): shown is CatalogueNotice =>
  typeof shown === "object" && "label" in shown;

const renderNotice = ({
  label,
  wholeRun,
  message,
  detail,
  items,
}: CatalogueNotice) =>
  [
    `- Heading: ${label}`,
    ...(wholeRun === undefined ? [] : [`- Whole run: ${wholeRun}`]),
    ...(message === null ? [] : [`- Body: ${plainText(message)}`]),
    ...(detail === undefined ? [] : [`- Detail: ${plainText(detail)}`]),
    ...(items === undefined || items.length === 0
      ? []
      : ["- Items:", ...items.map((item) => `  - ${plainText(item)}`)]),
  ].join("\n");

const isParagraphs = (shown: CopyExample[1]): shown is readonly Copy[] =>
  Array.isArray(shown);

const render = (shown: CopyExample[1]): string => {
  if (isNotice(shown)) return renderNotice(shown);
  if (isParagraphs(shown)) return shown.map(render).join("\n\n");
  return plainText(shown);
};

export const copyCatalogue = (
  module: string,
  examples: readonly CopyExample[],
): string => {
  const labels = new Set<string>();
  const sections = examples.map(([label, shown]) => {
    if (labels.has(label)) {
      throw new Error(`Two examples are labelled ${label}`);
    }
    labels.add(label);
    return `## ${label}\n\n${render(shown)}`;
  });
  return `${[`# ${module}`, ...sections].join("\n\n")}\n`;
};

export const expectCopyCatalogue = async (
  examples: readonly CopyExample[],
): Promise<void> => {
  const testPath = expect.getState().testPath;
  if (testPath === undefined || !testPath.endsWith(".test.ts")) {
    throw new Error(
      "A copy catalogue is checked from a copy module's .test.ts",
    );
  }
  const module = testPath
    .slice(testPath.lastIndexOf("/src/") + "/src/".length)
    .replace(/\.test\.ts$/, ".ts");
  await expect(copyCatalogue(module, examples)).toMatchFileSnapshot(
    testPath.replace(/\.test\.ts$/, ".copy.md"),
  );
};
