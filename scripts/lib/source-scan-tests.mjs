const SCANS_SOURCE = /\b(?:readdirSync|sourceFileNames)\(/;
const QUOTES = ['"', "'", "`"];
const packageSrc = (path) => path.match(/^packages\/[^/]+\/src\//)?.[0];
const namesPath = (text, path) =>
  QUOTES.some((quote) => text.includes(`${quote}${path}${quote}`));

export function sourceScanTests(changed, tests) {
  const touched = new Set(changed.map(packageSrc).filter(Boolean));
  const scansTouchedSource = (test) =>
    touched.has(packageSrc(test.path)) && SCANS_SOURCE.test(test.text);
  const readsChangedFile = (test) =>
    changed.some((path) => namesPath(test.text, path));
  return tests
    .filter((test) => scansTouchedSource(test) || readsChangedFile(test))
    .map((test) => test.path);
}
