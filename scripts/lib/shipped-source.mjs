const SOURCE = /\.tsx?$/;
const NOT_SHIPPED =
  /\.(?:test|stories)\.tsx?$|test-helpers|test-utils|-fixture\.|\.d\.ts$/;

export const isShippedSource = (file) =>
  SOURCE.test(file) && !NOT_SHIPPED.test(file);

export const TEST_FILE_NAMES =
  "A file only tests import has `test-helpers` or `-fixture.` in its name.";
