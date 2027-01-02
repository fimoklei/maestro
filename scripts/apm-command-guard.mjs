import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g;
const QUOTED = /"(?:[^"\\]|\\.)*"|'[^']*'/g;
const APM_CALL =
  /^\s*(?:(?:env|time|command)\s+|\w+=\S*\s+)*(?:\S*[\\/])?apm(?:\.exe)?\s+(uninstall|compile)\b(.*)$/;
const GLOBAL = /(?:^|\s)(?:-g|--global)(?=\s|$)/;
const PACKAGE = /(?:^|\s)(?!-)[^\s-]\S*/;
const REDIRECT = /\d?>&?\s*\S+/g;
const DRY = /(?:^|\s)--(?:validate|dry-run)(?=\s|$)/;

function refusal(part) {
  const [, verb, rest] = part.match(APM_CALL) ?? [];
  if (verb === "compile" && !DRY.test(rest)) {
    return "apm compile overwrites AGENTS.md and CLAUDE.md. Run it with --validate or --dry-run.";
  }
  if (verb === "uninstall" && GLOBAL.test(rest)) {
    const named = PACKAGE.test(rest.replace(REDIRECT, ""));
    if (!named) {
      return "apm uninstall -g without a package deletes beyond its lockfile. Name the package.";
    }
  }
  return null;
}

export function refusedApmCommands(command) {
  return command
    .replace(HEREDOC, "$3")
    .replace(QUOTED, "quoted")
    .split(/&&|\|\||[;|\n]/)
    .map(refusal)
    .filter((message) => message !== null);
}

function commandIn(input) {
  try {
    return JSON.parse(input).tool_input?.command ?? "";
  } catch {
    return "";
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const refused = refusedApmCommands(commandIn(readFileSync(0, "utf8")));
  if (refused.length > 0) {
    console.error(`[apm-command-guard] ${refused.join(" ")}`);
    process.exitCode = 2;
  }
}
