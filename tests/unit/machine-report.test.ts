import { describe, expect, it } from "vitest";
import {
  type FailedReading,
  type MachineReading,
  machineReport,
} from "../../scripts/lib/machine-report.mjs";

const SECOND = 10_000_000;
const startedAt = Date.parse("2027-01-01T18:02:50.000Z");
const after = (seconds: number) => startedAt + seconds * 1000;

const reading = (
  second: number,
  given: Partial<MachineReading> = {},
): MachineReading => ({
  at: new Date(after(second)).toISOString(),
  cores: 4,
  freeBytes: 9 * 1024 ** 3,
  cpu: { idle: second * SECOND, clock: second * SECOND },
  disks: [],
  processes: [],
  ...given,
});

const report = (
  readings: (MachineReading | FailedReading)[],
  finishedAfter: number,
) => machineReport({ readings, startedAt, finishedAt: after(finishedAfter) });

describe("machineReport", () => {
  it("shows the processor, memory and disk use between two readings", () => {
    const lines = report(
      [
        reading(1, {
          cpu: { idle: 0, clock: 0 },
          disks: [{ name: "1 D:", idle: 0, bytes: 0, queue: 0, clock: 0 }],
        }),
        reading(6, {
          cpu: { idle: 1 * SECOND, clock: 5 * SECOND },
          disks: [
            {
              name: "1 D:",
              idle: 2 * SECOND,
              bytes: 50 * 1024 ** 2,
              queue: 7,
              clock: 5 * SECOND,
            },
          ],
        }),
      ],
      8,
    );

    expect(lines).toContainEqual(
      expect.stringMatching(
        /^18:02:56 {2}processor 80% {2}free memory 9\.0 GB {2}disk 1 D: 60% busy, 10\.0 MB\/s, queue 7 {2}/,
      ),
    );
  });

  it("names the busiest programs, each with the share of all cores that its processes took", () => {
    const lines = report(
      [
        reading(1, { processes: [`10 ${4 * SECOND} node.exe`] }),
        reading(6, {
          processes: [
            `10 ${14 * SECOND} node.exe`,
            `20 ${1 * SECOND} git.exe`,
            `21 ${3 * SECOND} git.exe`,
            "30 0 Registry",
          ],
        }),
      ],
      8,
    );

    expect(lines.join("\n")).toContain(
      "4 processes, busiest: node.exe 50%, git.exe 20%",
    );
    expect(lines.join("\n")).not.toContain("Registry");
  });

  it("counts only a new process's own time when it reuses a number", () => {
    const lines = report(
      [
        reading(1, { processes: [`10 ${90 * SECOND} node.exe`] }),
        reading(6, { processes: [`10 ${2 * SECOND} git.exe`] }),
      ],
      8,
    );

    expect(lines.join("\n")).toContain("busiest: git.exe 10%");
  });

  it("names the processor time of programs that ended between two readings", () => {
    const lines = report(
      [
        reading(1, {
          cpu: { idle: 0, clock: 0 },
          processes: ["10 0 node.exe"],
        }),
        reading(6, {
          cpu: { idle: 1 * SECOND, clock: 5 * SECOND },
          processes: [`10 ${4 * SECOND} node.exe`],
        }),
      ],
      8,
    );

    expect(lines.join("\n")).toContain(
      "busiest: node.exe 20%, ended programs and system overhead 60%",
    );
  });

  it("names a failed reading and keeps the samples around it", () => {
    const lines = report(
      [
        reading(1),
        reading(6),
        { at: new Date(after(11)).toISOString(), problem: "Invalid class" },
        reading(16),
      ],
      18,
    );

    expect(lines).toContain("18:03:01  no reading: Invalid class");
    expect(lines.filter((line) => line.includes("processor"))).toHaveLength(2);
    expect(lines.join("\n")).not.toContain("no sample for");
  });

  it("names a gap between two samples", () => {
    const lines = report([reading(1), reading(6), reading(38)], 40);

    expect(lines).toContain("no sample for 32.0 s, 18:02:56 to 18:03:28");
  });

  it("names a gap before the first sample and after the last one", () => {
    const lines = report([reading(12), reading(17)], 60);

    expect(lines).toContain("no sample for 12.0 s, 18:02:50 to 18:03:02");
    expect(lines).toContain("no sample for 43.0 s, 18:03:07 to 18:03:50");
  });

  it("names no gap while the samples keep their pace", () => {
    const lines = report([reading(1), reading(6), reading(12)], 15);

    expect(lines.join("\n")).not.toContain("no sample for");
  });
});
