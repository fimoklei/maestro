export function childNodes(node) {
  const children = [...(node.jsDoc ?? [])];
  node.forEachChild((child) => {
    children.push(child);
  });
  return children;
}
