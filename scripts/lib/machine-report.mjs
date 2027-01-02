export const INTERVAL_MS = 5_000;
const GAP_MS = INTERVAL_MS * 2;
const BUSIEST = 5;
const MB = 1024 ** 2;
const GB = 1024 ** 3;
const TICKS_PER_MS = 10_000;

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

function programShares(from, to) {
  const before = processTimes(from);
  const spent = new Map();
  for (const [key, { name, ticks }] of processTimes(to)) {
    const earlier = before.get(key)?.ticks ?? 0;
    const own = ticks >= earlier ? ticks - earlier : ticks;
    spent.set(name, (spent.get(name) ?? 0) + own);
  }
  const available =
    (Date.parse(to.at) - Date.parse(from.at)) * TICKS_PER_MS * to.cores;
  return [...spent].map(([name, ticks]) => [name, ticks / available]);
}

function programUse(from, to) {
  const shares = programShares(from, to);
  const running = shares.reduce((sum, [, share]) => sum + share, 0);
  const ended = busyShare(from.cpu, to.cpu) - running;
  return [
    ...shares
      .filter(([, share]) => share > 0)
      .sort(([, one], [, other]) => other - one)
      .slice(0, BUSIEST),
    ...(ended >= 0.01 ? [["ended programs and system overhead", ended]] : []),
  ]
    .map(([name, share]) => `${name} ${percent(share)}`)
    .join(", ");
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
    `${to.processes.length} processes, busiest: ${programUse(from, to)}`,
  ].join("  ");

function gapLines(from, to) {
  const length = to - from;
  return length < GAP_MS
    ? []
    : [
        `no sample for ${(length / 1000).toFixed(1)} s, ${clockTime(from)} to ${clockTime(to)}`,
      ];
}

export const isMachineReading = ({ cores, freeBytes, cpu, disks, processes }) =>
  [cores, freeBytes, cpu?.idle, cpu?.clock].every(Number.isFinite) &&
  Array.isArray(disks) &&
  Array.isArray(processes);

const problemLine = ({ at, problem = "figures are missing" }) =>
  `${clockTime(at)}  no reading: ${problem}`;

export function machineReport({ readings, startedAt, finishedAt }) {
  const lines = [];
  let previousTime = startedAt;
  let previous = null;
  for (const reading of readings) {
    const time = Date.parse(reading.at);
    lines.push(...gapLines(previousTime, time));
    previousTime = time;
    if (!isMachineReading(reading)) {
      lines.push(problemLine(reading));
      continue;
    }
    if (previous !== null) lines.push(sampleLine(previous, reading));
    previous = reading;
  }
  return [...lines, ...gapLines(previousTime, finishedAt)];
}
