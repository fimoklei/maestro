// Measures, in a real browser, whether each table screen's table fits its
// panel at a few widths, with and without a detail pane open, and that band 2
// and an open pane hide nothing. happy-dom measures nothing.

import { browserFailure } from "./browser-check.mjs";

const SEEDED_PATH = "/inventory/skills";

const TABLE_SCREENS = [
  { screen: "Deploy-state", path: "/", pane: true, bar: false },
  { screen: "Skills", path: SEEDED_PATH, pane: true, bar: true },
  { screen: "Prompts", path: "/inventory/prompts", pane: true, bar: true },
  { screen: "Harness", path: "/harness", pane: true, bar: true },
  { screen: "Repositories", path: "/repositories", pane: false, bar: false },
];

const SEEDED_SCREEN = "Skills";
const SEEDED_NAME_LENGTH = 61;
const SEEDED_STATUS_COUNTS = 2;
const STATUS_COUNT = "main [data-band-row] [data-count]:not([inert] *)";
const STATUS_COUNTS_SHOWN = `document.querySelectorAll(${JSON.stringify(STATUS_COUNT)}).length >= ${SEEDED_STATUS_COUNTS}`;
const STATUS_COUNTS_WAIT_MS = 15_000;
export const SEED_COMMAND =
  "pnpm smoke:ready --scenario behind,edits-in-harness";
const SEED_HINT = `seed with \`${SEED_COMMAND}\``;

// 1440 is roomy; 1104 is the widest the pane once floated at; 1024 folds the
// sidebar; 900 is the narrow check of #1456; 390 is a phone.
const VIEWPORTS = [1440, 1360, 1104, 1024, 1000, 900, 768, 720, 440, 390];
const VIEWPORT_HEIGHT = 900;

// Sub-pixel layout can leave a fitting table a fraction wider than its room.
const TOLERANCE_PX = 1;

export function tableFitReport(measurements) {
  const measured = measurements.filter(isTableReading);
  const shown = new Set(measured.map((m) => m.screen));
  const rowless = measurements.filter((m) => m.rows === false);
  const empty = rowless.filter((m) => !shown.has(m.screen));
  const unseeded = measurements
    .filter((m) => m.screen === SEEDED_SCREEN && m.rows !== false)
    .flatMap(seedShortfalls);
  const unmeasured = [
    ...empty.map((m) => `${whereOf(m)}: no rows to measure — ${SEED_HINT}`),
    ...unseeded,
  ];
  const seeded = unseeded.length === 0 && shown.has(SEEDED_SCREEN);
  const missing = measurements.flatMap(missingParts);
  const lost = rowless
    .filter((m) => shown.has(m.screen))
    .map((m) => `${whereOf(m)}: the rows it showed at another width are gone`);
  const failures = measured.flatMap((m) => {
    if (m.paneOpened === false) return [];
    const where = whereOf(m);
    const overflow = Math.round(m.tableWidth - m.roomWidth);
    return [
      ...(m.tableWidth - m.roomWidth <= TOLERANCE_PX
        ? []
        : [
            `${where}: the table is ${overflow}px wider than its ${m.roomWidth}px scroll container`,
          ]),
      ...(m.cut?.length ? [`${where}: band 2 cuts ${m.cut.join(", ")}`] : []),
      ...(m.unfound ?? []).map((part) => `${where}: no ${part} to measure`),
      ...(m.covered?.length
        ? [
            `${where}: the detail pane covers the ${m.covered.join(", ")} columns`,
          ]
        : []),
      ...((m.paneOverflow ?? 0) <= TOLERANCE_PX
        ? []
        : [
            `${where}: the detail pane is ${Math.round(m.paneOverflow)}px wider than its panel`,
          ]),
      ...(m.outOfView?.length
        ? [`${where}: ${m.outOfView.join(", ")} out of view`]
        : []),
    ];
  });
  const uneven = measurements.flatMap((m) => {
    const buttons = Object.entries(m.bar ?? {});
    if (new Set(buttons.map(([, height]) => height)).size <= 1) return [];
    const heights = buttons.map(([name, height]) => `${name} ${height}px`);
    return [
      `${m.screen}, viewport ${m.viewport}px: the selection bar's buttons differ in height: ${heights.join(", ")}`,
    ];
  });
  const faults = [...failures, ...uneven, ...lost];
  return seeded
    ? { failures: [...faults, ...missing], unmeasured }
    : { failures: faults, unmeasured: [...unmeasured, ...missing] };
}

function whereOf(m) {
  const pane = m.detailOpen ? ", detail pane open" : "";
  return `${m.screen}${pane}, viewport ${m.viewport}px`;
}

function missingParts(m) {
  const where = whereOf(m);
  return [
    ...(m.detailOpen && m.paneOverflow === undefined
      ? [`${where}: the detail pane closed before it was measured`]
      : []),
    ...(m.paneOpened === false
      ? [
          `${where}: a row did not open its detail pane, so the table beside it was not measured`,
        ]
      : []),
    ...(m.cut === null ? [`${where}: no band 2 row to measure`] : []),
    ...(m.bar === null
      ? [`${where}: selecting a row showed no selection bar to measure`]
      : []),
  ];
}

function isTableReading(measurement) {
  return measurement.rows !== false && measurement.bar === undefined;
}

function seedShortfalls(m) {
  const where = whereOf(m);
  return [
    ...(m.longestName < SEEDED_NAME_LENGTH
      ? [
          `${where}: the longest name has ${m.longestName} characters, not the ${SEEDED_NAME_LENGTH} to measure — ${SEED_HINT}`,
        ]
      : []),
    ...(m.statusCounts < SEEDED_STATUS_COUNTS
      ? [
          `${where}: band 2 shows ${m.statusCounts} status counts, not the ${SEEDED_STATUS_COUNTS} to measure — ${SEED_HINT}`,
        ]
      : []),
  ];
}

// Runs inside the page, so it may use nothing from this module's scope.
async function measureScreens(screens, viewport, statusCount) {
  const until = async (find, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const found = find();
      if (found) return found;
      if (Date.now() > end) return null;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };
  const settle = () =>
    new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  // The screen's own table: the previous screen's stays mounted a while.
  const gridOf = (screen) => () => {
    if (document.querySelector("main h1")?.textContent !== screen) return null;
    const table = document.querySelector("main table[role=grid]");
    return table?.querySelector("tbody tr[id]") ? table : null;
  };
  // The shown header cells an open pane lies over; a hidden table shows none.
  const coveredBy = (table, pane) => {
    const over = pane.getBoundingClientRect();
    return [...table.querySelectorAll("thead th")]
      .filter((th) => {
        const cell = th.getBoundingClientRect();
        return (
          cell.width > 0 &&
          Math.min(cell.right, over.right) - Math.max(cell.left, over.left) >
            1 &&
          Math.min(cell.bottom, over.bottom) - Math.max(cell.top, over.top) > 0
        );
      })
      .map((th) => th.textContent.trim() || "checkbox");
  };
  const paneFit = (pane) => {
    const panel = pane
      .closest("[data-pane-slot]")
      .parentElement.getBoundingClientRect();
    const outOfView = [
      ...pane.querySelectorAll(
        "button[aria-label^='Close'], button[aria-label^='Actions for']",
      ),
    ]
      .filter((control) => {
        const box = control.getBoundingClientRect();
        return (
          box.left < Math.max(panel.left, 0) - 1 ||
          box.right > Math.min(panel.right, innerWidth) + 1 ||
          box.bottom > innerHeight + 1
        );
      })
      .map((control) => control.getAttribute("aria-label"));
    const unfound =
      pane.querySelector("button[aria-label^='Close']") === null
        ? ["Close detail button"]
        : [];
    return {
      paneOverflow: pane.getBoundingClientRect().width - panel.width,
      outOfView,
      unfound,
    };
  };
  const cutInBand = () => {
    const row = document.querySelector("main [data-band-row]");
    if (row === null) return null;
    const edge = row.getBoundingClientRect().right + 1;
    const cut = [
      ...row.querySelectorAll("dd, [data-word], [data-count], [data-age]"),
    ]
      .filter((value) => !value.closest("[inert], .sr-only"))
      .filter(
        (value) =>
          value.getBoundingClientRect().right > edge ||
          (value.clientWidth > 0 && value.scrollWidth > value.clientWidth + 1),
      )
      .map((value) => value.textContent.trim());
    const over = row.scrollWidth - row.clientWidth;
    return over > 1 ? [...cut, `its own row by ${over}px`] : cut;
  };
  const widths = (table, detailOpen) => {
    let room = table.parentElement;
    while (room && getComputedStyle(room).overflowX === "visible")
      room = room.parentElement;
    const pane = detailOpen
      ? document.querySelector("main aside[aria-label$=' detail']")
      : null;
    return {
      detailOpen,
      tableWidth: table.getBoundingClientRect().width,
      roomWidth: room.clientWidth,
      cut: cutInBand(),
      ...(pane === null
        ? {}
        : { covered: coveredBy(table, pane), ...paneFit(pane) }),
    };
  };
  // A narrowed panel hides columns a render after it resizes, so read the
  // widths only once two readings agree.
  const steadyWidths = async (findTable, detailOpen) => {
    let last = null;
    for (let tries = 0; tries < 15; tries++) {
      await settle();
      await new Promise((resolve) => setTimeout(resolve, 200));
      const now = widths(findTable(), detailOpen);
      if (
        last?.tableWidth === now.tableWidth &&
        last.roomWidth === now.roomWidth &&
        String(last.cut) === String(now.cut) &&
        last.paneOverflow === now.paneOverflow
      )
        return now;
      last = now;
    }
    return last;
  };

  const barHeights = async (table) => {
    const box = table.querySelector(
      "tbody tr[id] [role=checkbox]:not([aria-disabled=true])",
    );
    if (box === null) return null;
    box.click();
    const bar = await until(
      () => document.querySelector("main fieldset[data-motion='float-in']"),
      5_000,
    );
    if (bar === null) return null;
    await settle();
    const heights = Object.fromEntries(
      [...bar.querySelectorAll("button")].map((button) => [
        button.textContent.trim() || button.getAttribute("aria-label"),
        button.offsetHeight,
      ]),
    );
    bar.querySelector("button[aria-label='Clear selection']").click();
    return heights;
  };

  const nameLength = (row) =>
    row.querySelector("[data-name]")?.textContent.length ?? 0;
  const seed = (table) => ({
    longestName: Math.max(
      0,
      ...[...table.querySelectorAll("tbody tr[id]")].map(nameLength),
    ),
    statusCounts: document.querySelectorAll(statusCount).length,
  });

  const results = [];
  for (const { screen, path, pane: hasPane, bar: hasBar } of screens) {
    history.pushState(null, "", path);
    dispatchEvent(new PopStateEvent("popstate"));
    const grid = gridOf(screen);
    const table = await until(grid, 15_000);
    if (table === null) {
      results.push({ screen, viewport, rows: false });
      continue;
    }
    results.push({
      screen,
      viewport,
      ...(await steadyWidths(() => grid() ?? table, false)),
      ...seed(grid() ?? table),
    });
    if (hasBar)
      results.push({
        screen,
        viewport,
        bar: await barHeights(grid() ?? table),
      });

    if (!hasPane) continue;
    const opens = [
      ...(grid() ?? table).querySelectorAll("tbody tr[id].cursor-pointer"),
    ].sort((a, b) => nameLength(b) - nameLength(a))[0];
    opens?.click();
    const pane =
      opens === undefined
        ? null
        : await until(
            () => document.querySelector("main aside[aria-label$=' detail']"),
            5_000,
          );
    if (pane === null) {
      results.push({ screen, viewport, paneOpened: false });
      continue;
    }
    results.push({
      screen,
      viewport,
      ...(await steadyWidths(() => grid() ?? table, true)),
    });
    pane.querySelector("button[aria-label^='Close']")?.click();
  }
  return results;
}

function waitForStatusCounts(webOrigin, browse) {
  browse("open", `${webOrigin}${SEEDED_PATH}`);
  try {
    browse(
      "wait",
      "--fn",
      STATUS_COUNTS_SHOWN,
      "--timeout",
      String(STATUS_COUNTS_WAIT_MS),
    );
  } catch (failure) {
    console.log(
      `[smoke:fit] stopped waiting for the status counts on ${SEEDED_SCREEN}: ${browserFailure(failure)}`,
    );
  }
}

export function checkTableFit({
  webOrigin,
  browser: { browse, browseWithInput },
}) {
  const measurements = [];
  const stopped = [];
  let screens = TABLE_SCREENS;
  let current = VIEWPORTS[0];
  try {
    waitForStatusCounts(webOrigin, browse);
    for (const viewport of VIEWPORTS) {
      current = viewport;
      browse("set", "viewport", String(viewport), String(VIEWPORT_HEIGHT));
      const answer = JSON.parse(
        browseWithInput(
          `(${measureScreens})(${JSON.stringify(screens)}, ${viewport}, ${JSON.stringify(STATUS_COUNT)})`,
          "eval",
          "--stdin",
          "--json",
        ),
      );
      if (!answer.success)
        throw new Error(`measuring at ${viewport}px failed: ${answer.error}`);
      measurements.push(...answer.data.result);
      // A screen without rows stays without them; waiting again only costs time.
      const empty = new Set(
        answer.data.result.filter((m) => m.rows === false).map((m) => m.screen),
      );
      screens = screens.filter(({ screen }) => !empty.has(screen));
    }
  } catch (failure) {
    if (measurements.length === 0) throw failure;
    stopped.push(
      `viewport ${current}px and narrower: ${browserFailure(failure)}`,
    );
  } finally {
    try {
      browse("close");
    } catch {
      // already closed
    }
  }
  const { failures, unmeasured } = tableFitReport(measurements);
  return {
    failures,
    unmeasured: [...unmeasured, ...stopped],
    measured: measurements.filter(isTableReading).length,
    bars: [...new Set(measurements.filter((m) => m.bar).map((m) => m.screen))],
  };
}
