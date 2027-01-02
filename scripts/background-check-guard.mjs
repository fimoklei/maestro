import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g;
const QUOTED = /"(?:[^"\\]|\\.)*"|'[^']*'/g;
const LINE_CONTINUATION = /\\\r?\n/g;
const REDIRECT = /\d?>&\d|&>/g;
const FAILS_AT_ONCE = /\|\|\s*exit\s+(?!0\b)\S+/g;
const STOPS_ON_FAILURE = /(?:^|[;\n])\s*set\s+-\w*e/;
const PASSES_A_CODE_ON = /^\s*exit\s+\$/;
const ONLY_CLOSES_A_GROUP = /^[\s)}]*$/;
const CHECK =
  /^[\s({]*(?:(?:env|time|command)\s+|\w+=\S*\s+)*(?:pnpm\s+(?:-\S+\s+\S+\s+)*(?:(?:run|exec)\s+)?(?:test|typecheck|lint|verify|knip|vitest)(?![\w-])|(?:\S*\/)?vitest\s+(?:run|related)\b|node\s+\S*scripts\/(?:run-tests|lint|verify)\.mjs)/;

const runsCheck = (part) =>
  part.split(/&&|\|/).some((command) => CHECK.test(command));

export function hidesCheckResult(command) {
  const shell = command
    .replace(HEREDOC, "$3")
    .replace(QUOTED, "quoted")
    .replace(LINE_CONTINUATION, " ")
    .replace(REDIRECT, "")
    .replace(FAILS_AT_ONCE, "");
  if (STOPS_ON_FAILURE.test(shell)) return false;
  const parts = shell
    .split(/\|\||[;\n]|(?<!&)&(?!&)/)
    .filter((part) => !ONLY_CLOSES_A_GROUP.test(part));
  const last = parts.pop() ?? "";
  return !PASSES_A_CODE_ON.test(last) && parts.some(runsCheck);
}

function toolInput(input) {
  try {
    return JSON.parse(input).tool_input ?? {};
  } catch {
    return {};
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { command = "", run_in_background: background } = toolInput(
    readFileSync(0, "utf8"),
  );
  if (background && hidesCheckResult(command)) {
    console.error(
      "[background-check-guard] A failed check here would be reported as passed. Make the check the last command, or end with `exit $code`. `pnpm verify --affected` runs lint, typecheck and the affected tests with one result. Read the output afterwards; the test scripts keep theirs in `.logs/test.log`.",
    );
    process.exitCode = 2;
  }
}
