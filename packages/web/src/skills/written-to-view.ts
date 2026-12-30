import type { BulkDeployReport, WriteReport } from "@maestro/core";
import {
  folderReports,
  folderRows,
  writtenToLine,
} from "../deploy-state/written-to-copy";
import type { WrittenToRow } from "../ui/written-to";

export function writtenToRows(input: {
  ran: BulkDeployReport;
  report: WriteReport;
  skipped: readonly string[];
  statedElsewhere: ReadonlySet<string>;
  retry: boolean;
}): WrittenToRow[] {
  const { ran, statedElsewhere, retry } = input;
  const asked = new Set([
    ...ran.deployed.map((row) => row.name),
    ...ran.attention.map((row) => row.name),
    ...ran.failed.flatMap((line) => line.names),
    ...input.skipped,
  ]);
  const folders = folderReports(input.report.places).map((folder) => ({
    ...folder,
    skills: folder.skills.filter((skill) => asked.has(skill.name)),
  }));
  return folderRows(folders, (folder) =>
    writtenToLine(folder, { statedElsewhere, retry }),
  );
}

export function landedByRetry(
  ran: BulkDeployReport,
  retry: { release: string; landed: readonly string[] } | null,
): { name: string; version: string }[] {
  if (retry === null) return [];
  return ran.failed
    .filter((line) => line.error === "deploy-incomplete")
    .flatMap((line) => line.names)
    .filter((name) => retry.landed.includes(name))
    .map((name) => ({ name, version: retry.release }));
}
