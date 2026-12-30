import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const READER =
  /^\s*(?:cat|head|tail|less|more|nl|bat|type|gc|Get-Content|sed(?!.*\s(?:-i|--in-place)))\s/i;
const RULE_FILE = /[^\s"'|;&<>]*\.claude[\\/]rules[\\/][^\s"'|;&<>]+/g;
const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g;

export function shellReadRules(command) {
  return command
    .replace(HEREDOC, "$3")
    .split(/[;&|\n]+/)
    .filter((part) => READER.test(part))
    .flatMap((part) => part.match(RULE_FILE) ?? []);
}

function commandIn(input) {
  try {
    return JSON.parse(input).tool_input?.command ?? "";
  } catch {
    return "";
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = shellReadRules(commandIn(readFileSync(0, "utf8")));
  if (files.length > 0) {
    console.error(
      `[rule-read-guard] Read ${files.join(", ")} with the Read tool, one call per file, not the shell.`,
    );
    process.exitCode = 2;
  }
}
