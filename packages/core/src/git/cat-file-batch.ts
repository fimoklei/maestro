import { ProcessFailedError, runProcessBytes } from "../process/run-process";
import { gitOptions } from "./non-interactive";
import { isObjectId } from "./object-id";

const OBJECT_HEADER = /^[0-9a-f]{40,64} (\w+) (\d+)$/;

export async function readBlobs(
  root: string,
  specs: readonly string[],
): Promise<(Buffer | null)[]> {
  // The protocol is line-based: a spec holding a newline cannot be asked.
  const askable = specs.filter((spec) => !spec.includes("\n"));
  if (askable.length === 0) {
    return specs.map(() => null);
  }
  const outcome = await runProcessBytes(
    "git",
    ["-C", root, "cat-file", "--batch"],
    { ...gitOptions(), maxBuffer: 256 * 1024 * 1024 },
    askable.map((spec) => `${spec}\n`).join(""),
  );
  if (!outcome.ok) {
    throw new ProcessFailedError(outcome);
  }
  const { stdout } = outcome;

  const answers = new Map<string, Buffer | null>();
  let offset = 0;
  for (const spec of askable) {
    const end = stdout.indexOf(0x0a, offset);
    if (end === -1) {
      throw new Error("cat-file answered fewer objects than asked");
    }
    const header = stdout.subarray(offset, end).toString("utf8");
    offset = end + 1;
    const match = OBJECT_HEADER.exec(header);
    if (match === null) {
      answers.set(spec, null);
      continue;
    }
    const size = Number(match[2]);
    answers.set(
      spec,
      match[1] === "blob" ? stdout.subarray(offset, offset + size) : null,
    );
    offset += size + 1;
  }
  return specs.map((spec) => answers.get(spec) ?? null);
}

export async function readObjectIds(
  root: string,
  specs: readonly string[],
): Promise<(string | null)[]> {
  if (specs.length === 0) {
    return [];
  }
  const outcome = await runProcessBytes(
    "git",
    ["-C", root, "cat-file", "--batch-check=%(objectname)"],
    { ...gitOptions(), maxBuffer: 256 * 1024 * 1024 },
    specs.map((spec) => `${spec}\n`).join(""),
  );
  if (!outcome.ok) {
    throw new ProcessFailedError(outcome);
  }
  const answers = outcome.stdout.toString("utf8").split("\n").slice(0, -1);
  if (answers.length !== specs.length) {
    throw new Error("cat-file answered another number of objects than asked");
  }
  return answers.map((answer) => (isObjectId(answer) ? answer : null));
}
