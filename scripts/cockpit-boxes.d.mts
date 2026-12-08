export type Box = {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
};
export function boxesScript(selector: string): string;
export function boxesReport(selector: string, boxes: Box[]): string;
