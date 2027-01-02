import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

import {
  INTERVAL_MS,
  isMachineReading,
  machineReport,
} from "./lib/machine-report.mjs";
import { powershellCommand } from "./lib/windows-processes.mjs";

const STOP_LIMIT_MS = 5_000;

const READ_MACHINE = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$cpu = [wmisearcher]'SELECT PercentProcessorTime, Timestamp_Sys100NS FROM Win32_PerfRawData_PerfOS_Processor WHERE Name = ''_Total'''
$memory = [wmisearcher]'SELECT AvailableBytes FROM Win32_PerfRawData_PerfOS_Memory'
$disks = [wmisearcher]'SELECT Name, PercentIdleTime, DiskBytesPersec, CurrentDiskQueueLength, Timestamp_Sys100NS FROM Win32_PerfRawData_PerfDisk_PhysicalDisk WHERE Name <> ''_Total'''
$processes = [wmisearcher]'SELECT ProcessId, Name, KernelModeTime, UserModeTime FROM Win32_Process WHERE ProcessId <> 0'
function Read-Machine {
  $reading = @{ cores = [Environment]::ProcessorCount }
  foreach ($each in $cpu.Get()) { $reading.cpu = @{ idle = $each['PercentProcessorTime']; clock = $each['Timestamp_Sys100NS'] } }
  foreach ($each in $memory.Get()) { $reading.freeBytes = $each['AvailableBytes'] }
  $reading.disks = @(foreach ($each in $disks.Get()) { @{ name = $each['Name']; idle = $each['PercentIdleTime']; bytes = $each['DiskBytesPersec']; queue = $each['CurrentDiskQueueLength']; clock = $each['Timestamp_Sys100NS'] } })
  $reading.processes = @(foreach ($each in $processes.Get()) { $each['ProcessId'], ($each['KernelModeTime'] + $each['UserModeTime']), $each['Name'] -join ' ' })
  $reading
}
while ($true) {
  $watch = [Diagnostics.Stopwatch]::StartNew()
  try { $reading = Read-Machine } catch { $reading = @{ problem = $_.Exception.Message } }
  $reading.at = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ', [Globalization.CultureInfo]::InvariantCulture)
  [Console]::Out.WriteLine((ConvertTo-Json $reading -Compress -Depth 4))
  [Threading.Thread]::Sleep([Math]::Max(0, ${INTERVAL_MS} - $watch.ElapsedMilliseconds))
}
`;

export const windowsSampler = () => powershellCommand(READ_MACHINE);

function readingIn(row) {
  try {
    const reading = JSON.parse(row);
    return Number.isNaN(Date.parse(reading.at)) ? [] : [reading];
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
      const earlyStop = stopped;
      child.kill();
      let timer;
      const limit = new Promise((done) => {
        timer = setTimeout(done, STOP_LIMIT_MS);
      });
      await Promise.race([ended, limit]);
      clearTimeout(timer);
      return earlyStop;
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

function printSamples({ rows, earlyStop, startedAt, finishedAt, print }) {
  const readings = rows.flatMap(readingIn);
  print(
    `\nThe machine during the tests, sampled every ${INTERVAL_MS / 1000} s. Times are in UTC, a program's share is of all cores.`,
  );
  if (earlyStop !== null)
    print(
      `Samples are missing: the sampler stopped after ${(earlyStop.after / 1000).toFixed(1)} s: ${earlyStop.reason}`,
    );
  else if (readings.filter(isMachineReading).length < 2)
    print("Samples are missing: the sampler gave fewer than two readings");
  for (const line of machineReport({ readings, startedAt, finishedAt }))
    print(line);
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
  const earlyStop = await sampling.stop();
  if (exitCode !== 0)
    printSamples({
      rows: sampling.rows,
      earlyStop,
      startedAt,
      finishedAt,
      print,
    });
  return exitCode;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [file, ...args] = process.argv.slice(2);
  process.exitCode = await runWithSamples({ command: { file, args } });
}
