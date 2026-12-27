import { basename } from "node:path";

if (process.execPath === process.env.MAESTRO_SMOKE_GH) {
  const { runSmokeGh } = await import("./smoke-gh.mjs");
  const [command, ...rest] = process.argv.slice(1);
  runSmokeGh(command === undefined ? [] : [basename(command), ...rest]);
}
