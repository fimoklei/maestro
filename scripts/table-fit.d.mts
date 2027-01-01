import type { BrowserSession } from "./browser-check.mjs";

export type TableMeasurement =
  | {
      screen: string;
      viewport: number;
      detailOpen: boolean;
      tableWidth: number;
      roomWidth: number;
      cut?: string[] | null;
      unfound?: string[];
      longestName?: number;
      statusCounts?: number;
      /** The shown columns an open detail pane lies over, by header. */
      covered?: string[];
      paneOverflow?: number;
      outOfView?: string[];
    }
  | { screen: string; viewport: number; bar: Record<string, number> | null }
  | { screen: string; viewport: number; rows: false }
  | { screen: string; viewport: number; paneOpened: false };

export interface TableFitReport {
  /** One sentence per table that does not fit or band 2 that cuts a value. */
  failures: string[];
  unmeasured: string[];
  /** Screens that showed no rows, so had no table to measure. */
  skipped: string[];
}

export const SEED_COMMAND: string;

export function tableFitReport(
  measurements: TableMeasurement[],
): TableFitReport;

export function checkTableFit(input: {
  webOrigin: string;
  browser: BrowserSession;
}): TableFitReport & { measured: number; bars: string[] };
