export interface Gap {
  tool: string;
  /** The exact command (or link) that closes this gap. */
  fix: string;
}

export interface PrerequisiteCheck {
  gaps: Gap[];
  /** Set when apm answered with a version outside the supported range. */
  apmWarning: string | null;
}

export function checkPrerequisites(input: {
  nodeVersion: string;
  requiredMajor: number;
  platform: string;
  apmRange: { floor: string; ceiling: string };
  run: (cmd: string, args: string[]) => string;
}): PrerequisiteCheck;

export function formatGaps(gaps: Gap[]): string;

export function checkSummary(apmWarning: string | null): string;
