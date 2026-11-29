export function pathsOf(text) {
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(text)?.[1];
  if (frontmatter === undefined) return null;
  const inline = /^paths:[ \t]*(\S.*)$/m.exec(frontmatter)?.[1];
  if (inline !== undefined) {
    return inline.split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
  }
  return [...frontmatter.matchAll(/^\s+-\s+"?([^"\n]+?)"?\s*$/gm)].map(
    (m) => m[1],
  );
}
