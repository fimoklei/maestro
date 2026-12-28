import ts from "typescript-6";

const COMMENT_OPENING = /\/[/*]/g;

export function commentsByLine(path, text) {
  const openings = Array.from(
    text.matchAll(COMMENT_OPENING),
    ({ index }) => index,
  );
  if (openings.length === 0) return new Map();
  const holdsOpening = ({ pos, end }) =>
    openings.some((opening) => opening >= pos && opening < end);
  const kind = path.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : /\.m?js$/.test(path)
      ? ts.ScriptKind.JS
      : ts.ScriptKind.TS;
  const source = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    false,
    kind,
  );
  const ranges = new Map();
  const visit = (node) => {
    for (const range of [
      ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
      ...(ts.getTrailingCommentRanges(text, node.pos) ?? []),
    ]) {
      ranges.set(range.pos, range.end);
    }
    for (const child of node.getChildren(source)) {
      if (holdsOpening(child)) visit(child);
    }
  };
  visit(source);

  const lines = new Map();
  for (const [pos, end] of ranges) {
    const first = source.getLineAndCharacterOfPosition(pos).line + 1;
    text
      .slice(pos, end)
      .split("\n")
      .forEach((part, i) => {
        lines.set(first + i, `${lines.get(first + i) ?? ""} ${part}`);
      });
  }
  return lines;
}
