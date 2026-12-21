export type TableMeasurement =
  | {
      screen: string;
      viewport: number;
      detailOpen: boolean;
      tableWidth: number;
      roomWidth: number;
      cut?: string[];
      /** The shown columns an open detail pane lies over, by header. */
      covered?: string[];
      paneOverflow?: number;
      outOfView?: string[];
    }
  | { screen: string; viewport: number; bar: Record<string, number> }
  | { screen: string; viewport: number; rows: false }
  | { screen: string; viewport: number; paneOpened: false };

export interface TableFitReport {
  /** One sentence per table that does not fit or band 2 that cuts a value. */
  failures: string[];
  /** Screens that showed no rows, so had no table to measure. */
  skipped: string[];
}

export function tableFitReport(
  measurements: TableMeasurement[],
): TableFitReport;

export function checkTableFit(input: {
  webOrigin: string;
  session: string;
}): TableFitReport & { measured: number; bars: string[] };
