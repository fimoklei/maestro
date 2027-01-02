import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import type { CopyExample } from "../copy-catalogue";
import { machineValues, readNotice, unselectedControls } from "../test-utils";
import type { NoticeWords } from "../ui/notice";
import { plainText } from "../ui/phrase";
import { deployNotice } from "./notice-copy";

export const codes = <Code extends string>(all: Record<Code, true>) =>
  Object.keys(all) as Code[];

export const refusal = (code: string) => new HttpError(422, "unused", code);

export type NoticeSurface = {
  name: string;
  read: (error: unknown) => NoticeWords;
  codes: readonly string[];
  fallbackCode?: string;
};

export const UNKNOWN_CODE = "a-code-this-build-predates";

const noticesOf = ({ read, codes }: NoticeSurface) =>
  [...codes, UNKNOWN_CODE].map(
    (code) => [code, readNotice(read(refusal(code)))] as const,
  );

const LINKED = [
  { kind: "tool-folder", path: "~/.claude/skills" },
  { kind: "skill-folder", path: "~/.claude/skills/tdd" },
] as const;

const linkedRefusal = (linked: (typeof LINKED)[number]) =>
  new HttpError(409, "unused", "destination-symlinked", { linked });

const HAND_MADE = ["~/.claude/skills/tdd", "~/.agents/skills/caveman"];

const handMadeRefusal = new HttpError(409, "unused", "hand-made-skill-folder", {
  handMade: HAND_MADE.slice(0, 1),
});

const handMadeTwoRefusal = new HttpError(
  409,
  "unused",
  "hand-made-skill-folder",
  { handMade: HAND_MADE },
);

export const RECEIPT_FILE = `${"a".repeat(64)}.json`;

export const receiptRefusal = new HttpError(
  409,
  "unused",
  "deployment-receipt-refused",
  { deploymentReceipt: RECEIPT_FILE },
);

export const malformedRequest = new HttpError(
  400,
  "Maestro couldn't start this change. Reload the page, then try again.",
  "invalid-body",
  { detail: "The request carries a type, a name and a target." },
);

export const surfaceExamples = (
  surfaces: readonly NoticeSurface[],
): CopyExample[] => [
  ...surfaces.flatMap(({ name, read, codes }) =>
    [...codes, UNKNOWN_CODE].map(
      (code): CopyExample => [
        `${name} · ${code === UNKNOWN_CODE ? "no known code" : code}`,
        read(refusal(code)),
      ],
    ),
  ),
  ...surfaces.flatMap(({ name, read, codes }): CopyExample[] => [
    ...LINKED.map(
      (linked): CopyExample => [
        `${name} · linked ${linked.kind}`,
        read(linkedRefusal(linked)),
      ],
    ),
    [`${name} · hand-made skill folder named`, read(handMadeRefusal)],
    [`${name} · hand-made skill folders named`, read(handMadeTwoRefusal)],
    ...(codes.includes("deployment-receipt-refused")
      ? [
          [
            `${name} · deployment receipt named`,
            read(receiptRefusal),
          ] satisfies CopyExample,
        ]
      : []),
  ]),
];

export function describeNoticeSurfaces(surfaces: readonly NoticeSurface[]) {
  describe.each(surfaces)("$name", (each) => {
    const fallback = readNotice(each.read(refusal(UNKNOWN_CODE)));

    it("has its own notice for every server code", () => {
      for (const code of each.codes) {
        if (code === each.fallbackCode) continue;
        expect(readNotice(each.read(refusal(code))), code).not.toEqual(
          fallback,
        );
      }
    });

    it("gives every server code a label", () => {
      for (const [code, notice] of noticesOf(each)) {
        expect(notice?.label, code).toMatch(/^[A-Z]/);
      }
    });

    it("states a failure no row covers as an unknown outcome", () => {
      expect(fallback).toEqual(readNotice(each.read(new Error("offline"))));
      expect(fallback?.label).toMatch(/outcome unknown$/);
    });

    it("names every control it points to as select {Control}", () => {
      for (const [code, notice] of noticesOf(each)) {
        expect(unselectedControls(notice?.message ?? ""), code).toEqual([]);
        expect(unselectedControls(notice?.detail ?? ""), code).toEqual([]);
      }
    });

    it("never renders the thrown message", () => {
      const error = new HttpError(
        422,
        "Request failed with status 422.",
        "sunspots",
      );
      expect(JSON.stringify(readNotice(each.read(error)))).not.toContain("422");
    });

    it("keeps the server's request-shape sentence for a malformed request", () => {
      const notice = each.read(malformedRequest);
      expect(notice.label).toBe(deployNotice(malformedRequest, null, []).label);
      expect(notice.message).toBe(malformedRequest.message);
      expect(notice.detail).toBeUndefined();
    });

    it("sets apart the path the server read", () => {
      const { read } = each;
      const [tool, skill] = LINKED;
      expect(machineValues(read(linkedRefusal(tool)).message ?? "")).toEqual([
        tool.path,
      ]);
      expect(machineValues(read(linkedRefusal(skill)).message ?? "")).toEqual([
        `rm ${skill.path}`,
      ]);
    });

    it.runIf(each.codes.includes("deployment-receipt-refused"))(
      "names the deployment receipt to move, and a retry only after that",
      () => {
        const { message, detail } = each.read(receiptRefusal);

        expect(machineValues(message ?? "")).toEqual([
          RECEIPT_FILE,
          "~/.apm/deployment-receipts",
        ]);
        expect(plainText(message ?? "")).toMatch(
          /^Move .* out of .*, then select Retry (deploy|removal|update)/,
        );
        expect(plainText(detail ?? "")).not.toMatch(/retry/i);
      },
    );

    it("sets apart every folder the server named", () => {
      const { read } = each;
      expect(machineValues(read(handMadeRefusal).message ?? "")).toEqual(
        HAND_MADE.slice(0, 1),
      );
      expect(machineValues(read(handMadeTwoRefusal).message ?? "")).toEqual(
        HAND_MADE,
      );
    });
  });
}
