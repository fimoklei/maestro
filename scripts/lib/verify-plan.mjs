const REF = /^[\w@][\w./@~-]*$/;
const FLAGS = new Set(["--force", "--affected", "--since"]);

const step = (name, args, options = {}) => ({
  name,
  command: "pnpm",
  args,
  log: `${name}.log`,
  writesOwnLog: false,
  ...options,
});

export function verifyPlan(argv) {
  const affected = argv.includes("--affected");
  const sinceAt = argv.indexOf("--since");
  const since = sinceAt === -1 ? null : (argv[sinceAt + 1] ?? "");

  const unknown = argv.find(
    (arg, index) =>
      !FLAGS.has(arg) && (sinceAt === -1 || index !== sinceAt + 1),
  );
  if (unknown !== undefined) throw new Error(`Unknown option ${unknown}`);
  if (since !== null && !affected) throw new Error("--since needs --affected");
  if (since !== null && !REF.test(since)) {
    throw new Error("--since takes a ref, such as origin/main");
  }

  const test = affected
    ? ["test:affected", ...(since === null ? [] : ["--since", since])]
    : ["test"];
  return {
    force: argv.includes("--force"),
    reuses: !affected,
    steps: [
      step("lint", ["lint"]),
      step("typecheck", ["typecheck"]),
      step("test", test, { writesOwnLog: true }),
    ],
  };
}
