export function touchesApm(paths: string[]): boolean;

export function apmLegs(range: { floor: string; ceiling: string }): {
  name: string;
  version: string;
  role: "floor" | "ceiling";
}[];
