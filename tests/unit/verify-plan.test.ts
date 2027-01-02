import { describe, expect, it } from "vitest";
import { verifyPlan } from "../../scripts/lib/verify-plan.mjs";

const commands = (argv: string[]) =>
  verifyPlan(argv).steps.map(({ args }) => args.join(" "));

describe("what pnpm verify runs", () => {
  it("runs lint, typecheck and every test without a flag", () => {
    expect(commands([])).toEqual(["lint", "typecheck", "test"]);
  });

  it("runs only the affected tests with --affected", () => {
    expect(commands(["--affected"])).toEqual([
      "lint",
      "typecheck",
      "test:affected",
    ]);
  });

  it("compares against the ref after --since", () => {
    expect(commands(["--affected", "--since", "origin/main"])).toEqual([
      "lint",
      "typecheck",
      "test:affected --since origin/main",
    ]);
  });

  it("reuses and records a green run only for the whole suite", () => {
    expect(verifyPlan([]).reuses).toBe(true);
    expect(verifyPlan(["--force"]).reuses).toBe(true);
    expect(verifyPlan(["--affected"]).reuses).toBe(false);
  });

  it("checks everything again with --force", () => {
    expect(verifyPlan([]).force).toBe(false);
    expect(verifyPlan(["--force"]).force).toBe(true);
  });

  it.each([
    [["--since", "origin/main"], "--since needs --affected"],
    [["--affected", "--since"], "--since takes a ref"],
    [["--affected", "--since", "--force"], "--since takes a ref"],
    [["--afected"], "Unknown option --afected"],
    [["--affected", "--since", "a b"], "--since takes a ref"],
  ])("refuses %j", (argv, message) => {
    expect(() => verifyPlan(argv)).toThrow(message);
  });
});
