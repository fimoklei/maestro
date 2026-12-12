import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function catalogues(root) {
  const packages = join(root, "packages");
  let names;
  try {
    names = readdirSync(packages);
  } catch {
    return [];
  }
  return names
    .flatMap((name) => {
      const src = join(packages, name, "src");
      try {
        return readdirSync(src, { recursive: true, encoding: "utf8" })
          .filter((file) => file.endsWith(".copy.md"))
          .map((file) => join(src, file));
      } catch {
        return [];
      }
    })
    .sort();
}

export function printCatalogues(root) {
  return catalogues(root)
    .map((path) => readFileSync(path, "utf8"))
    .join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  process.stdout.write(printCatalogues(root));
}
