import { execFileSync } from "node:child_process";
import { join } from "node:path";

const MAX_ROUNDS = 5;
const START_FORMAT = "yyyy-MM-ddTHH:mm:ss.ffffffZ";

const LIST_PROCESSES = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$rows = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CreationDate, Name | ForEach-Object {
  $started = $null
  if ($_.CreationDate) { $started = $_.CreationDate.ToUniversalTime().ToString('${START_FORMAT}', [Globalization.CultureInfo]::InvariantCulture) }
  [pscustomobject]@{ pid = $_.ProcessId; parentPid = $_.ParentProcessId; name = $_.Name; startedAt = $started }
}
ConvertTo-Json -Compress -InputObject @($rows)
`;

const STOP_PROCESSES = `
$invariant = [Globalization.CultureInfo]::InvariantCulture
$held = @()
$targets = ConvertFrom-Json $env:MAESTRO_STOP_TARGETS
foreach ($target in $targets) {
  try {
    $process = [Diagnostics.Process]::GetProcessById($target.pid)
    $null = $process.Handle
    if ($process.StartTime.ToUniversalTime().ToString('${START_FORMAT}', $invariant) -cne $target.started) { continue }
    $process.Kill()
    $held += $process
  } catch { }
}
$gone = @(foreach ($process in $held) {
  if ($process.WaitForExit(5000)) {
    [pscustomobject]@{ pid = $process.Id; goneBy = [DateTime]::UtcNow.ToString('${START_FORMAT}', $invariant) }
  }
})
ConvertTo-Json -Compress -InputObject $gone
`;

const inSystem32 = (...parts) =>
  join(process.env.SystemRoot ?? "C:\\Windows", "System32", ...parts);

const powershell = (script, env = {}) =>
  JSON.parse(
    execFileSync(
      inSystem32("WindowsPowerShell", "v1.0", "powershell.exe"),
      ["-NoProfile", "-NonInteractive", "-Command", script],
      {
        encoding: "utf8",
        env: { ...process.env, ...env },
        maxBuffer: 16 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
        windowsHide: true,
      },
    ),
  );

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
    return powershell(LIST_PROCESSES);
  } catch {
    return null;
  }
}

function stopWindowsProcesses(targets) {
  try {
    return powershell(STOP_PROCESSES, {
      MAESTRO_STOP_TARGETS: JSON.stringify(
        targets.map(({ pid, startedAt }) => ({ pid, started: startedAt })),
      ),
    });
  } catch {
    return [];
  }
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
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const alive = system.read();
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

    for (const { pid, goneBy } of system.stop(targets)) {
      const target = targets.find((each) => each.pid === pid);
      const member = members.find((each) => isSame(each, target));
      member.goneBy = goneBy;
    }
  }
  return "still-running";
}
