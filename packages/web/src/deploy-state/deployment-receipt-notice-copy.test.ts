import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { receiptNotice, receiptOf } from "./deployment-receipt-notice-copy";
import { RECEIPT_FILE, receiptRefusal } from "./notice-surface-test-helpers";

const AGAIN = "then select Retry update.";

const CATALOGUE: readonly CopyExample[] = [
  [
    "Deployment receipt · file named",
    receiptNotice(RECEIPT_FILE, undefined, AGAIN),
  ],
  [
    "Deployment receipt · no file named",
    receiptNotice(undefined, undefined, AGAIN),
  ],
];

describe("Deployment receipt notice copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("reads the file the server named, and nothing that isn't text", () => {
    const refusal = (body: unknown) =>
      new HttpError(409, "unused", "deployment-receipt-refused", body);

    expect(receiptOf(receiptRefusal)).toBe(RECEIPT_FILE);
    expect(receiptOf(refusal({ deploymentReceipt: 1 }))).toBeUndefined();
    expect(receiptOf(refusal(null))).toBeUndefined();
    expect(receiptOf(new Error("offline"))).toBeUndefined();
  });
});
