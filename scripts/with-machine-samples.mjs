import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

import { inSystem32 } from "./lib/windows-processes.mjs";

const INTERVAL_MS = 5_000;
const GAP_MS = INTERVAL_MS * 2;
const STOP_LIMIT_MS = 5_000;
const BUSIEST = 5;
const MB = 1024 ** 2;
const GB = 1024 ** 3;
const TICKS_PER_MS = 10_000;

const READ_MACHINE = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$cpu = [wmisearcher]'SELECT PercentProcessorTime, Timestamp_Sys100NS FROM Win32_PerfRawData_PerfOS_Processor WHERE Name = "_Total"'
$memory = [wmisearcher]'SELECT AvailableBytes FROM Win32_PerfRawData_PerfOS_Memory'
$disks = [wmisearcher]'SELECT Name, PercentIdleTime, DiskBytesPersec, CurrentDiskQueueLength, Timestamp_Sys100NS FROM Win32_PerfRawData_PerfDisk_PhysicalDisk WHERE Name <> "_Total"'
$processes = [wmisearcher]'SELECT ProcessId, Name, KernelModeTime, UserModeTime FROM Win32_Process WHERE ProcessId <> 0'
while ($true) {
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $reading = @{ cores = [Environment]::ProcessorCount }
  foreach ($each in $cpu.Get()) { $reading.cpu = @{ idle = $each['PercentProcessorTime']; clock = $each['Timestamp_Sys100NS'] } }
  foreach ($each in $memory.Get()) { $reading.freeBytes = $each['AvailableBytes'] }
  $reading.disks = @(foreach ($each in $disks.Get()) { @{ name = $each['Name']; idle = $each['PercentIdleTime']; bytes = $each['DiskBytesPersec']; queue = $each['CurrentDiskQueueLength']; clock = $each['Timestamp_Sys100NS'] } })
  $reading.processes = @(foreach ($each in $processes.Get()) { $each['ProcessId'], ($each['KernelModeTime'] + $each['UserModeTime']), $each['Name'] -join ' ' })
  $reading.at = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ', [Globalization.CultureInfo]::InvariantCulture)
  [Console]::Out.WriteLine((ConvertTo-Json $reading -Compress -Depth 4))
  [Threading.Thread]::Sleep([Math]::Max(0, ${INTERVAL_MS} - $watch.ElapsedMilliseconds))
}
`;

const windowsSampler = () => ({
  file: inSystem32("WindowsPowerShell", "v1.0", "powershell.exe"),
  args: [
    "-NoProfile",
    "-NonInteractive",
    "-EncodedCommand",
    Buffer.from(READ_MACHINE, "utf16le").toString("base64"),
  ],
});

const clockTime = (time) => new Date(time).toISOString().slice(11, 19);
const percent = (share) =>
  `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`;
const busyShare = (from, to) =>
  1 - (to.idle - from.idle) / (to.clock - from.clock);

const processTimes = ({ processes }) =>
  new Map(
    processes.map((row) => {
      const [, pid, ticks, name] = /^(\d+) (\d+) (.*)$/.exec(row) ?? [];
      return [`${pid} ${name}`, { name, ticks: Number(ticks) }];
    }),
  );

function busiestPrograms(from, to) {
  const before = processTimes(from);
  const spent = new Map();
  for (const [key, { name, ticks }] of processTimes(to)) {
    const earlier = before.get(key)?.ticks ?? 0;
    const own = ticks >= earlier ? ticks - earlier : ticks;
    spent.set(name, (spent.get(name) ?? 0) + own);
  }
  const available =
    (Date.parse(to.at) - Date.parse(from.at)) * TICKS_PER_MS * to.cores;
  return [...spent]
    .filter(([, ticks]) => ticks > 0)
    .sort(([, one], [, other]) => other - one)
    .slice(0, BUSIEST)
    .map(([name, ticks]) => `${name} ${percent(ticks / available)}`);
}

function diskUse(from, to) {
  return to.disks.flatMap((disk) => {
    const earlier = from.disks.find(({ name }) => name === disk.name);
    if (earlier === undefined) return [];
    const seconds = (disk.clock - earlier.clock) / TICKS_PER_MS / 1000;
    const speed = (disk.bytes - earlier.bytes) / MB / seconds;
    return `disk ${disk.name} ${percent(busyShare(earlier, disk))} busy, ${speed.toFixed(1)} MB/s, queue ${disk.queue}`;
  });
}

const sampleLine = (from, to) =>
  [
    clockTime(to.at),
    `processor ${percent(busyShare(from.cpu, to.cpu))}`,
    `free memory ${(to.freeBytes / GB).toFixed(1)} GB`,
    ...diskUse(from, to),
    `${to.processes.length} processes, busiest: ${busiestPrograms(from, to).join(", ")}`,
  ].join("  ");

function gapLines(from, to) {
  const length = to - from;
  return length < GAP_MS
    ? []
    : [
        `no sample for ${(length / 1000).toFixed(1)} s, ${clockTime(from)} to ${clockTime(to)}`,
      ];
}

export function machineReport({ readings, startedAt, finishedAt }) {
  const lines = readings.flatMap((reading, index) => {
    const earlier = readings[index - 1];
    return [
      ...gapLines(
        earlier === undefined ? startedAt : Date.parse(earlier.at),
        Date.parse(reading.at),
      ),
      ...(earlier === undefined ? [] : [sampleLine(earlier, reading)]),
    ];
  });
  const last = readings.at(-1);
  return [
    ...lines,
    ...gapLines(
      last === undefined ? startedAt : Date.parse(last.at),
      finishedAt,
    ),
  ];
}

function readingIn(row) {
  try {
    return [JSON.parse(row)];
  } catch {
    return [];
  }
}

const failedStart = (error) => ({
  rows: [],
  stop: async () => ({ after: 0, reason: error.message }),
});

function startSampler({ file, args }) {
  const startedAt = Date.now();
  const rows = [];
  let complaint = "";
  let stopped = null;
  const child = spawn(file, args, {
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  createInterface({ input: child.stdout }).on("line", (row) => rows.push(row));
  child.stderr.on("data", (chunk) => {
    complaint += chunk;
  });
  const ended = new Promise((done) => {
    const end = (reason) => {
      stopped ??= { after: Date.now() - startedAt, reason };
      done();
    };
    child.on("error", (error) => end(error.message));
    child.on("close", (code) =>
      end(complaint.trim().split(/\r?\n/)[0] || `exit code ${code}`),
    );
  });
  return {
    rows,
    async stop() {
      const early = stopped;
      child.kill();
      let timer;
      const limit = new Promise((done) => {
        timer = setTimeout(done, STOP_LIMIT_MS);
      });
      await Promise.race([ended, limit]);
      clearTimeout(timer);
      return early;
    },
  };
}

const runCommand = ({ file, args }) =>
  new Promise((done) => {
    const child = spawn(file, args, { stdio: "inherit" });
    child.on("error", (error) => {
      process.stderr.write(`${file} did not start: ${error.message}\n`);
      done(1);
    });
    child.on("close", (code) => done(code ?? 1));
  });

function printSamples({ rows, early, startedAt, finishedAt, print }) {
  print(
    `\nThe machine during the tests, sampled every ${INTERVAL_MS / 1000} s. Times are in UTC, a program's share is of all cores.`,
  );
  if (early !== null)
    print(
      `Samples are missing: the sampler stopped after ${(early.after / 1000).toFixed(1)} s: ${early.reason}`,
    );
  try {
    const readings = rows.flatMap(readingIn);
    const lines = machineReport({ readings, startedAt, finishedAt });
    if (readings.length < 2 && early === null)
      print(
        "Samples are missing: the sampler gave fewer than the two readings a sample needs",
      );
    for (const line of lines) print(line);
  } catch (error) {
    print(`Samples are missing: a reading is unreadable: ${error.message}`);
  }
}

export async function runWithSamples({
  command,
  sampler = windowsSampler(),
  print = console.log,
}) {
  const startedAt = Date.now();
  let sampling;
  try {
    sampling = startSampler(sampler);
  } catch (error) {
    sampling = failedStart(error);
  }
  const exitCode = await runCommand(command);
  const finishedAt = Date.now();
  const early = await sampling.stop();
  if (exitCode !== 0)
    printSamples({ rows: sampling.rows, early, startedAt, finishedAt, print });
  return exitCode;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [file, ...args] = process.argv.slice(2);
  process.exitCode = await runWithSamples({ command: { file, args } });
}
