import { appendFileSync } from "node:fs";

const envFile = process.env.CLAUDE_ENV_FILE;

if (envFile) {
  appendFileSync(envFile, "\nset -o pipefail\n");
}
