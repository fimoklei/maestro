import { readdirSync } from "node:fs";
import { sep } from "node:path";

export const sourceFileNames = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).map((name) =>
    name.split(sep).join("/"),
  );
