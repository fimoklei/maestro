import { execFileSync } from "node:child_process";
import { join } from "node:path";

const MAX_ROUNDS = 5;
const START_FORMAT = "yyyy-MM-ddTHH:mm:ss.ffffffZ";

const LIST_PROCESSES = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$invariant = [Globalization.CultureInfo]::InvariantCulture
$query = [wmisearcher]'SELECT ProcessId, ParentProcessId, CreationDate, Name FROM Win32_Process'
$rows = foreach ($each in $query.Get()) {
  $started = ''
  if ($each['CreationDate']) { $started = [Management.ManagementDateTimeConverter]::ToDateTime($each['CreationDate']).ToUniversalTime().ToString('${START_FORMAT}', $invariant) }
  'alive', $each['ProcessId'], $each['ParentProcessId'], $started, $each['Name'] -join [char]9
}
[Console]::Out.WriteLine($rows -join [char]10)
`;

const STOP_PROCESSES = `
$invariant = [Globalization.CultureInfo]::InvariantCulture
$held = @()
foreach ($target in $env:MAESTRO_STOP_TARGETS -split ';') {
  try {
    $id, $started = $target -split ' '
    $process = [Diagnostics.Process]::GetProcessById($id)
    $null = $process.Handle
    if ($process.StartTime.ToUniversalTime().ToString('${START_FORMAT}', $invariant) -cne $started) { continue }
    $process.Kill()
    $held += $process
  } catch { }
}
foreach ($process in $held) {
  if ($process.WaitForExit(5000)) {
    [Console]::Out.WriteLine(('gone', $process.Id, [DateTime]::UtcNow.ToString('${START_FORMAT}', $invariant) -join [char]9))
  }
}
`;

const inSystem32 = (...parts) =>
  join(process.env.SystemRoot ?? "C:\\Windows", "System32", ...parts);

export const powershellCommand = (script) => ({
  file: inSystem32("WindowsPowerShell", "v1.0", "powershell.exe"),
  args: ["-NoProfile", "-NonInteractive", "-Command", script],
});

const powershell = (script, env = {}) => {
  const { file, args } = powershellCommand(script);
  return execFileSync(file, args, {
    encoding: "utf8",
    env: { ...process.env, ...env },
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true,
  })
    .split(/\r?\n/)
    .map((line) => line.split("\t"));
};

function aliveIn(rows) {
  const alive = rows
    .filter(([kind]) => kind === "alive")
    .map(([, pid, parentPid, startedAt, name]) => ({
      pid: Number(pid),
      parentPid: Number(parentPid),
      name,
      startedAt: startedAt === "" ? null : startedAt,
    }));
  return alive.length === 0 ? null : alive;
}

const goneIn = (rows) =>
  rows
    .filter(([kind]) => kind === "gone")
    .map(([, pid, goneBy]) => ({ pid: Number(pid), goneBy }));

const TCP_LINE = /^\s*TCP\s+\S+:(\d+)\s+(\S+)\s.*?(\d+)\s*$/;
const LISTENING_REMOTES = new Set(["0.0.0.0:0", "[::]:0"]);

export function listenersInNetstat(output, port) {
  const sockets = output.split("\n").flatMap((line) => {
    const read = TCP_LINE.exec(line);
    return read === null
      ? []
      : [{ port: Number(read[1]), remote: read[2], pid: Number(read[3]) }];
  });
  if (sockets.length === 0) return null;
  const pids = sockets
    .filter(
      (socket) => socket.port === port && LISTENING_REMOTES.has(socket.remote),
    )
    .map(({ pid }) => pid);
  return [...new Set(pids)];
}

export function readWindowsListeners(port) {
  try {
    const output = execFileSync(inSystem32("netstat.exe"), ["-ano"], {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    });
    return listenersInNetstat(output, port);
  } catch {
    return null;
  }
}

export function readWindowsProcesses() {
  try {
    return aliveIn(powershell(LIST_PROCESSES));
  } catch {
    return null;
  }
}

function stopWindowsProcesses(targets) {
  const rows = powershell(STOP_PROCESSES + LIST_PROCESSES, {
    MAESTRO_STOP_TARGETS: targets
      .map(({ pid, startedAt }) => `${pid} ${startedAt}`)
      .join(";"),
  });
  return { gone: goneIn(rows), alive: aliveIn(rows) };
}

const startedAfter = (child, parent) =>
  child.startedAt !== null &&
  parent.startedAt !== null &&
  parent.startedAt <= child.startedAt;

export function processTable(processes) {
  const byPid = new Map(processes.map((each) => [each.pid, each]));
  return {
    startOf: (pid) => byPid.get(pid)?.startedAt ?? null,
    nameOf: (pid) => byPid.get(pid)?.name ?? null,
    parentOf(pid) {
      const child = byPid.get(pid);
      if (child === undefined) return null;
      const parent = byPid.get(child.parentPid);
      return parent !== undefined && startedAfter(child, parent)
        ? parent.pid
        : 0;
    },
  };
}

const isSame = (one, other) =>
  one.pid === other.pid && one.startedAt === other.startedAt;

export function stopWindowsRun(
  root,
  system = { read: readWindowsProcesses, stop: stopWindowsProcesses },
) {
  const members = [];
  let alive = system.read();
  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (alive === null) return "unknown";
    if (round === 0) {
      if (!alive.some((each) => isSame(each, root))) return "not-running";
      members.push({ ...root });
    }

    const started = (child) =>
      members.some(
        (member) =>
          member.pid === child.parentPid &&
          startedAfter(child, member) &&
          (alive.some((each) => isSame(each, member)) ||
            child.startedAt <= (member.goneBy ?? "")),
      );
    const targets = [];
    for (const each of alive.toSorted((a, b) =>
      (a.startedAt ?? "").localeCompare(b.startedAt ?? ""),
    )) {
      const known = members.some((member) => isSame(each, member));
      if (!known && !started(each)) continue;
      const { pid, startedAt } = each;
      if (!known) members.push({ pid, startedAt });
      targets.push({ pid, startedAt });
    }
    if (targets.length === 0) return "stopped";

    let stopped;
    try {
      stopped = system.stop(targets);
    } catch {
      return "unknown";
    }
    for (const { pid, goneBy } of stopped.gone) {
      const target = targets.find((each) => each.pid === pid);
      const member = members.find((each) => isSame(each, target));
      member.goneBy = goneBy;
    }
    alive = stopped.alive;
  }
  return "still-running";
}
