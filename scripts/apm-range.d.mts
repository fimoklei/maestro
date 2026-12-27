type ApmRange = { floor: string; ceiling: string };

export function parseApmRange(text: string): ApmRange;

export function readApmRange(repoRoot: string): ApmRange;

export function withReadmeRange(readme: string, range: ApmRange): string;
