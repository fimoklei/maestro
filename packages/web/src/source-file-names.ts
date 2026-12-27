import { readdirSync } from "node:fs";
import { fromSystem } from "@maestro/core/path-form";

export const sourceFileNames = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).map((name) =>
    fromSystem(name, process.platform),
  );
