export interface TourStep {
  role: "button" | "menuitem" | "checkbox" | "gridcell";
  name: string;
  exact: boolean;
}

export const DIALOG_TOUR: { dialog: string; path: string; steps: TourStep[] }[];

export function tourStops(only: string | null): typeof DIALOG_TOUR;

export function tourReport(
  results: (
    | { dialog: string; title: string }
    | {
        dialog: string;
        reason: string;
      }
  )[],
): { lines: string[]; exitCode: number };
