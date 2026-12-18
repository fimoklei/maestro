import type { HarnessStage, PrimitiveRef } from "@maestro/core";
import type { LinkTarget } from "../ui/phrase";
import { openRowLink } from "../ui/use-table-screen";
import type { WriteResult } from "../ui/use-write-action";
import { rowId } from "./harness-columns";

/** The Harness screen with one row selected and its pane open. */
export const harnessRow = (
  ref: PrimitiveRef,
  stage: HarnessStage,
): LinkTarget => openRowLink("/harness", rowId({ ...ref, stage }));

// A write to the working tree lands in Pending proposal, even where the
// primitive also holds a later row (#865).
/** A primitive's Pending proposal row, by the Harness screen's row id. */
export const proposalRow = (ref: PrimitiveRef) =>
  rowId({ ...ref, stage: "pending-proposal" });

export const proposalLink = (ref: PrimitiveRef) =>
  harnessRow(ref, "pending-proposal");

/** What a navigation to the Harness screen carries. */
export type HarnessArrival = {
  /** A write that ended here; the screen says it once its read lands. */
  written?: WriteResult;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function isPart(
  part: unknown,
): part is WriteResult["sentence"]["parts"][number] {
  if (typeof part === "string") return true;
  if (!isRecord(part) || typeof part.text !== "string") return false;
  if (part.kind === "name" || part.kind === "machine") return true;
  return (
    part.kind === "link" &&
    isRecord(part.to) &&
    typeof part.to.pathname === "string" &&
    typeof part.to.search === "string"
  );
}

function writtenFrom(value: unknown): WriteResult | undefined {
  if (!isRecord(value) || !isRecord(value.sentence)) return undefined;
  const { parts } = value.sentence;
  if (!Array.isArray(parts) || !parts.every(isPart)) return undefined;
  const sentence = { parts };
  if (value.leftItsRow === true) return { sentence, leftItsRow: true };
  const { rows } = value;
  return Array.isArray(rows) && rows.every((row) => typeof row === "string")
    ? { sentence, rows }
    : undefined;
}

/** A navigation's state as the Harness screen reads it; history can hold anything. */
export function harnessArrival(state: unknown): HarnessArrival {
  if (!isRecord(state)) return {};
  return { written: writtenFrom(state.written) };
}
