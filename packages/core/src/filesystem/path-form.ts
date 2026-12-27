const EXTENDED_NETWORK = /^\/\/\?\/UNC\//i;
const EXTENDED_DRIVE = /^\/\/\?\/(?=[a-z]:\/)/i;
const ROOT = /^(?:[a-z]:\/|\/\/[^/]+(?:\/[^/]+)?|\/)/i;

export function fromSystem(raw: string, platform: NodeJS.Platform): string {
  if (platform !== "win32") {
    return tidy(raw.replace(/^\/+/, "/"));
  }
  const path = raw
    .replaceAll("\\", "/")
    .replace(EXTENDED_NETWORK, "//")
    .replace(EXTENDED_DRIVE, "")
    .replace(/^\/{3,}/, "/")
    .replace(/^[a-z]:/, (drive) => drive.toUpperCase());
  return tidy(path);
}

export function join(base: string, ...parts: string[]): string {
  const root = rootOf(base);
  return build(root, [base.slice(root.length), ...parts].join("/"));
}

export function resolveIn(base: string, path: string): string {
  return isAbsolute(path) ? join(path) : join(base, path);
}

export function relativeInside(root: string, path: string): string | null {
  const from = join(root);
  const to = join(path);
  if (to === from) {
    return "";
  }
  if (rootOf(from) !== rootOf(to)) {
    return null;
  }
  const prefix = from.endsWith("/") ? from : `${from}/`;
  return to.startsWith(prefix) ? to.slice(prefix.length) : null;
}

export function relativeBelow(root: string, path: string): string | null {
  return relativeInside(root, path) || null;
}

export function isAbsolute(path: string): boolean {
  return rootOf(path) !== "";
}

export function parentOf(path: string): string {
  const root = rootOf(path);
  const cut = path.lastIndexOf("/");
  if (root !== "" && cut < root.length) {
    return root;
  }
  return cut < 0 ? "." : path.slice(0, cut);
}

export function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function segmentsOf(path: string): string[] {
  return path.split("/").filter(Boolean);
}

function rootOf(path: string): string {
  return ROOT.exec(path)?.[0] ?? "";
}

function tidy(path: string): string {
  const root = rootOf(path);
  return attach(root, segmentsOf(path.slice(root.length)).join("/"));
}

function build(root: string, below: string): string {
  const kept: string[] = [];
  for (const segment of below.split("/")) {
    if (segment === "" || segment === ".") {
      continue;
    }
    if (segment !== "..") {
      kept.push(segment);
    } else if (kept.length > 0 && kept.at(-1) !== "..") {
      kept.pop();
    } else if (root === "") {
      kept.push("..");
    }
  }
  return attach(root, kept.join("/")) || ".";
}

function attach(root: string, below: string): string {
  if (root === "" || below === "") {
    return `${root}${below}`;
  }
  return root.endsWith("/") ? `${root}${below}` : `${root}/${below}`;
}
