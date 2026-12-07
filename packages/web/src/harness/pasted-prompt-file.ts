import {
  draftPrompt,
  type PromptFile,
  promptCategory,
} from "@maestro/core/prompt-file";

export type PasteTarget = {
  value: string;
  selectionStart: number;
  selectionEnd: number;
};

type PastedPrompt = {
  frontmatter: string;
  fields: Partial<PromptFile> & { text: string };
  category: string | null;
};

const withPaste = (field: PasteTarget, pasted: string): string =>
  field.value.slice(0, field.selectionStart) +
  pasted.replace(/\r\n?/g, "\n") +
  field.value.slice(field.selectionEnd);

export function readPastedPrompt(
  field: PasteTarget,
  pasted: string,
): PastedPrompt | null {
  const next = withPaste(field, pasted);
  const drafted = draftPrompt(next, null);
  if (drafted.text === next) return null;
  return {
    frontmatter: drafted.frontmatter,
    fields: {
      text: drafted.text,
      ...(drafted.description === ""
        ? {}
        : { description: drafted.description }),
      ...(drafted.example === "" ? {} : { example: drafted.example }),
    },
    category: promptCategory(drafted.frontmatter),
  };
}
