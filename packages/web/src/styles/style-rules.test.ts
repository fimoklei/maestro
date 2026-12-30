import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { sourceFileNames } from "../source-file-names";

// happy-dom renders without CSS, so these guards read the source instead.

// import.meta.url isn't a file URL here and cwd varies by invocation.
const srcDirCandidate = ["packages/web/src", "src"]
  .map((candidate) => resolve(process.cwd(), candidate))
  .find((candidate) => existsSync(candidate));

if (!srcDirCandidate) {
  throw new Error(`web source tree not found from cwd ${process.cwd()}`);
}

const SRC_DIR: string = srcDirCandidate;

function sourceFiles(): string[] {
  return sourceFileNames(SRC_DIR)
    .filter(
      (entry) =>
        /\.tsx?$/.test(entry) && !/\.(test|stories)\.tsx?$/.test(entry),
    )
    .map((entry) => `${SRC_DIR}/${entry}`);
}

const files = sourceFiles().map((path) => ({
  path,
  source: readFileSync(path, "utf8"),
}));

// A source tree with nothing in it would pass every rule below vacuously.
it("reads the web source tree", () => {
  expect(files.length).toBeGreaterThan(0);
});

// Preflight's ::placeholder mix (tailwindcss 4.3.2) falls under 4.5:1; gray 11 clears it.
describe("placeholder colour", () => {
  it("every input with a placeholder sets placeholder:text-gray-11", () => {
    const count = (source: string, needle: string) =>
      source.split(needle).length - 1;

    const offenders = files
      .filter(
        ({ source }) =>
          count(source, 'placeholder="') >
          count(source, "placeholder:text-gray-11"),
      )
      .map(({ path }) => path.slice(SRC_DIR.length));

    expect(offenders).toEqual([]);
  });
});

// Native controls follow color-scheme, not data-theme: without it an unchecked
// checkbox is pure white on the dark cockpit (#468).
describe("native control colour scheme", () => {
  const tokensCss = readFileSync(join(SRC_DIR, "styles/tokens.css"), "utf8");

  it.each([
    ["dark", '[data-theme="dark"]'],
    ["light", '[data-theme="light"]'],
  ])("the %s block declares its colour scheme", (theme, selector) => {
    const open = tokensCss.indexOf("{", tokensCss.indexOf(selector));
    const block = tokensCss.slice(open + 1, tokensCss.indexOf("}", open));

    expect(block).toMatch(new RegExp(`color-scheme:\\s*${theme};`));
  });
});

// Retired pre-rebuild token names; nothing may bring one back.
const ALIASES: Record<string, string[]> = {
  color: [
    "canvas",
    "chrome",
    "card",
    "inset",
    "active",
    "fg",
    "fg-2",
    "fg-3",
    "muted",
    "dim",
    "line-faint",
    "line-row",
    "line",
    "line-chip",
    "line-dashed",
    "line-drift",
    "line-amber-dim",
    "amber",
    "amber-hover",
    "amber-ink",
    "amber-bg",
    "amber-border",
    "green",
    "green-hover",
    "green-ink",
    "green-bg",
    "green-border",
    "danger-ink",
    "danger-bg",
    "danger-border",
    "dim-bg",
    "on-accent",
    "type-skill",
    "type-hook",
    "type-mcp",
    "type-bundle",
  ],
  text: ["subtitle", "body", "data", "desc", "mono-sm", "chip", "tag"],
  tracking: ["label", "tag"],
  radius: ["tag", "item", "card"],
  spacing: ["card-x", "row-y", "header-y"],
};

const either = (names: string[]) => `(?:${names.join("|")})`;
const COLOR_UTILITY =
  "(?:bg|text|border(?:-[trblxyse])?|ring|ring-offset|outline|divide|fill|stroke|decoration|accent|caret|shadow|from|via|to)";
const aliasPattern = new RegExp(
  `(?<![\\w-])(?:${[
    `${COLOR_UTILITY}-${either(ALIASES.color ?? [])}`,
    `text-${either(ALIASES.text ?? [])}`,
    `tracking-${either(ALIASES.tracking ?? [])}`,
    `rounded(?:-[trblse]{1,2})?-${either(ALIASES.radius ?? [])}`,
    `[a-z-]+-${either(ALIASES.spacing ?? [])}`,
    "m-label",
    "m-mono",
    ...Object.entries(ALIASES).map(
      ([kind, names]) => `--${kind}-${either(names)}`,
    ),
  ].join("|")})(?![\\w-])`,
  "g",
);
const aliasesIn = (source: string) =>
  [...source.matchAll(aliasPattern)].map((match) => match[0]);

describe("Control Room token aliases", () => {
  it("flags an alias and passes the token it resolved to", () => {
    expect(
      aliasesIn(
        'className="text-fg-2 hover:bg-amber-bg/50 rounded-item m-label" style={{ color: "var(--color-muted)" }}',
      ),
    ).toEqual([
      "text-fg-2",
      "bg-amber-bg",
      "rounded-item",
      "m-label",
      "--color-muted",
    ]);
    expect(
      aliasesIn(
        'className="text-gray-12 bg-amber-3 text-amber-11 rounded-control text-meta tracking-heading"',
      ),
    ).toEqual([]);
  });

  it("theme.css declares no alias", () => {
    const themeCss = readFileSync(join(SRC_DIR, "styles/theme.css"), "utf8");

    expect(aliasesIn(themeCss)).toEqual([]);
  });

  it("no source, test, story or stylesheet names an alias", () => {
    const webDir = resolve(SRC_DIR, "..");
    const offenders = [SRC_DIR, join(webDir, ".storybook")]
      .flatMap((dir) =>
        sourceFileNames(dir)
          .filter((entry) => /\.(tsx?|css|mdx)$/.test(entry))
          .map((entry) => `${dir}/${entry}`),
      )
      .filter((path) => !path.endsWith("style-rules.test.ts"))
      .flatMap((path) =>
        aliasesIn(readFileSync(path, "utf8")).map(
          (alias) => `${path.slice(webDir.length)}: ${alias}`,
        ),
      );

    expect(offenders).toEqual([]);
  });
});

// Page lines draw on edge and divider, never on a raw gray step (#1199).
describe("page lines", () => {
  it("no separator draws on gray 6", () => {
    const offenders = files.flatMap(({ path, source }) =>
      [
        ...source.matchAll(
          /(?<![\w-])(?:border(?:-[trblxy])?|divide)-gray-6(?![\w-])/g,
        ),
      ].map((match) => `${path.slice(SRC_DIR.length)}: ${match[0]}`),
    );

    expect(offenders).toEqual([]);
  });
});

describe("type ramp", () => {
  it("no component sets an arbitrary text value", () => {
    const offenders = files.flatMap(({ path, source }) =>
      [...source.matchAll(/text-\[[^\]]+\]/g)].map(
        (match) => `${path.slice(SRC_DIR.length)}: ${match[0]}`,
      ),
    );

    expect(offenders).toEqual([]);
  });
});

const ARBITRARY_BOX =
  /(?<![\w-])-?(?:(?:min-|max-)?[wh]|size|p[trblxyse]?|m[trblxyse]?|gap(?:-[xy])?|inset(?:-[xy])?|top|right|bottom|left|start|end|space-[xy])-\[[^\]]+\]/g;

const MEASURED_BOX_VALUES = [
  "max-h-[var(--radix-popover-content-available-height)]",
  "max-h-[inherit]",
  "w-[var(--radix-popover-trigger-width)]",
  "min-w-[var(--radix-select-trigger-width)]",
  "min-w-[min(var(--container-2xs),var(--radix-hover-card-content-available-width))]",
  "max-w-[min(var(--container-lg),var(--radix-hover-card-content-available-width))]",
  "max-h-[calc(100vh-7rem)]",
  "w-[calc(100%-2rem)]",
  "max-w-[calc(100%-var(--spacing-page))]",
  "h-[100cqh]",
  "min-h-[60vh]",
];

const arbitraryBoxValuesIn = (source: string) =>
  [...source.matchAll(ARBITRARY_BOX)]
    .map((match) => match[0])
    .filter((value) => !MEASURED_BOX_VALUES.includes(value));

describe("box sizes and spacing", () => {
  it("flags an arbitrary size or spacing value and passes a token", () => {
    expect(
      arbitraryBoxValuesIn(
        'className="max-w-[560px] pl-[13px] h-[40px] -mt-[3px] hover:gap-x-[2px] size-[18px] inset-[1px] data-[state=open]:p-dialog @max-[44rem]:hidden"',
      ),
    ).toEqual([
      "max-w-[560px]",
      "pl-[13px]",
      "h-[40px]",
      "-mt-[3px]",
      "gap-x-[2px]",
      "size-[18px]",
      "inset-[1px]",
    ]);
    expect(
      arbitraryBoxValuesIn(
        'className="max-w-dialog-frame h-dialog-row px-dialog gap-0.5 w-[var(--radix-popover-trigger-width)]"',
      ),
    ).toEqual([]);
  });

  it("no component sets an arbitrary size or spacing value", () => {
    const offenders = files.flatMap(({ path, source }) =>
      arbitraryBoxValuesIn(source).map(
        (value) => `${path.slice(SRC_DIR.length)}: ${value}`,
      ),
    );

    expect(offenders).toEqual([]);
  });
});

describe("letter-spacing", () => {
  it("no component sets an arbitrary tracking value", () => {
    const offenders = files.flatMap(({ path, source }) =>
      [...source.matchAll(/tracking-\[[^\]]+\]/g)].map(
        (match) => `${path.slice(SRC_DIR.length)}: ${match[0]}`,
      ),
    );

    expect(offenders).toEqual([]);
  });

  it("no component sets a label in spaced capitals", () => {
    const offenders = files.flatMap(({ path, source }) =>
      [...source.matchAll(/\buppercase\b/g)].map(
        (match) => `${path.slice(SRC_DIR.length)}: ${match[0]}`,
      ),
    );

    expect(offenders).toEqual([]);
  });
});

describe("focus ring colour", () => {
  it("every focus outline is blue-9", () => {
    const offenders = files.flatMap(({ path, source }) =>
      [
        ...source.matchAll(
          /focus(?:-visible)?:outline-(?!offset|none|\d)[\w-]+/g,
        ),
      ]
        .filter((match) => match[0] !== "focus-visible:outline-blue-9")
        .map((match) => `${path.slice(SRC_DIR.length)}: ${match[0]}`),
    );

    expect(offenders).toEqual([]);
  });
});

// Notice derives the alert role, so the literal occurs nowhere (#465).
// role="status" is unguarded on purpose (#615).
describe("assertive live regions", () => {
  it("no component writes a literal alert role", () => {
    const offenders = files.flatMap(({ path, source }) =>
      [...source.matchAll(/role=["']alert["']/g)].map(
        (match) => `${path.slice(SRC_DIR.length)}: ${match[0]}`,
      ),
    );

    expect(offenders).toEqual([]);
  });
});

// Under reduced motion only the spinner moves. Toasts are sonner's, which
// stills itself.
const SPINNER_FILE = "/ui/button.tsx";
const HOVER_HELPER = "/ui/hover-transition.ts";
const MOTION_MODULE = /\/ui\/motion\.(?:ts|css)$/;
const NO_PREFERENCE = "@media (prefers-reduced-motion: no-preference)";

function withoutComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}

const MOTION_UTILITY = /^(transition(-|$)|animate-|\[(animation|transition))/;

function motionUtilities(source: string): string[] {
  return (withoutComments(source).match(/[^\s"'`{}()]+/g) ?? []).filter(
    (token) => {
      const utility = token.split(/:(?![^[]*\])/).pop() ?? "";
      return MOTION_UTILITY.test(utility) && !/-none$/.test(utility);
    },
  );
}

function motionStyles(source: string): string[] {
  return (
    withoutComments(source).match(
      /\b(animation|transition)[A-Za-z]*\s*:\s*["'`\d]/g,
    ) ?? []
  );
}

/** Class tokens and inline styles that move whatever the reader asked for. */
function unguardedMotion(source: string): string[] {
  const unguarded = motionUtilities(source).filter(
    (token) => !token.split(/:(?![^[]*\])/).includes("motion-safe"),
  );
  return [...unguarded, ...motionStyles(source)];
}

function cssMotion(css: string): Array<{ index: number; text: string }> {
  return [
    ...withoutComments(css).matchAll(/(animation|transition)[a-z-]*\s*:[^;]*/g),
  ]
    .filter((match) => !/:\s*none\b/.test(match[0]))
    .map((match) => ({ index: match.index, text: match[0] }));
}

/** CSS animation and transition declarations outside a no-preference block. */
function unguardedCssMotion(css: string): string[] {
  const stripped = withoutComments(css);
  const guarded: Array<[number, number]> = [];
  for (
    let at = stripped.indexOf(NO_PREFERENCE);
    at !== -1;
    at = stripped.indexOf(NO_PREFERENCE, at + 1)
  ) {
    const open = stripped.indexOf("{", at);
    let depth = 0;
    let close = open;
    for (; close < stripped.length; close++) {
      if (stripped[close] === "{") depth++;
      if (stripped[close] === "}" && --depth === 0) break;
    }
    guarded.push([open, close]);
  }
  return cssMotion(css)
    .filter(
      ({ index }) =>
        !guarded.some(([open, close]) => index > open && index < close),
    )
    .map(({ text }) => text);
}

function infiniteCssRules(css: string): string[] {
  return [
    ...withoutComments(css).matchAll(/([^{}]+)\{[^{}]*\binfinite\b[^{}]*\}/g),
  ].map((match) => (match[1] ?? "").trim());
}

const INFINITE_UTILITY =
  /(?<![\w-])animate-(?:spin|pulse|ping|bounce)(?![\w-])/g;
const LITERAL_DURATION = /(?<![\w.-])\d*\.?\d+m?s(?![\w-])/g;

const cssFiles = sourceFileNames(SRC_DIR)
  .filter((entry) => entry.endsWith(".css"))
  .map((entry) => ({
    path: `${SRC_DIR}/${entry}`,
    source: readFileSync(join(SRC_DIR, entry), "utf8"),
  }));
const outsideModule = <T extends { path: string }>(list: T[]) =>
  list.filter(({ path }) => !MOTION_MODULE.test(path));

describe("reduced motion", () => {
  it("flags a utility without motion-safe and passes one with it", () => {
    expect(
      unguardedMotion(
        'className="transition-opacity data-[state=open]:animate-in [animation-duration:1s] motion-safe:transition-colors motion-safe:animate-pulse" // a transition',
      ),
    ).toEqual([
      "transition-opacity",
      "data-[state=open]:animate-in",
      "[animation-duration:1s]",
    ]);
    expect(unguardedMotion('style={{ transition: "opacity 1s" }}')).toEqual([
      'transition: "',
    ]);
    expect(unguardedMotion('import { X } from "./hover-transition";')).toEqual(
      [],
    );
    expect(unguardedMotion('className="animate-none transition-none"')).toEqual(
      [],
    );
  });

  it("flags a CSS declaration outside the no-preference block", () => {
    const css = `.a { transition: opacity 1s; }
${NO_PREFERENCE} { .b { animation: spin 1s; } }
.c { animation-name: spin; }
.d { transition: none; }`;
    expect(unguardedCssMotion(css)).toEqual([
      "transition: opacity 1s",
      "animation-name: spin",
    ]);
  });

  it("only the spinner moves without the motion-safe variant", () => {
    const offenders = files
      .filter(({ path }) => !path.endsWith(SPINNER_FILE))
      .flatMap(({ path, source }) =>
        unguardedMotion(source).map(
          (token) => `${path.slice(SRC_DIR.length)}: ${token}`,
        ),
      );

    expect(offenders).toEqual([]);
  });

  it("the spinner keeps turning under reduced motion", () => {
    const spinner = files.find(({ path }) => path.endsWith(SPINNER_FILE));

    expect(unguardedMotion(spinner?.source ?? "")).toContain("animate-spin");
  });

  it.each(cssFiles.map(({ path }) => path.slice(SRC_DIR.length)))(
    "%s moves only inside the no-preference block",
    (name) => {
      const css = cssFiles.find(({ path }) => path.endsWith(name))?.source;

      expect(unguardedCssMotion(css ?? "")).toEqual([]);
    },
  );
});

describe("scroll regions", () => {
  it("only ScrollRegion sets an overflow scroll class", () => {
    const offenders = files
      .filter(({ path }) => !path.endsWith("/ui/scroll-region.tsx"))
      .filter(({ source }) =>
        /\boverflow-(?:[xy]-)?(?:auto|scroll)\b/.test(source),
      )
      .map(({ path }) => path.slice(SRC_DIR.length));

    expect(offenders).toEqual([]);
  });
});

describe("named motions", () => {
  const moduleDurations = [
    ...readFileSync(join(SRC_DIR, "ui/motion.ts"), "utf8").matchAll(
      /"?([a-z-]+)"?: \{ enter: (\d+)(?:, exit: (\d+))?(?:, sequence: \d+)? \}/g,
    ),
  ].map(
    ([, name, enter, exit]) =>
      [
        name ?? "",
        {
          enter: Number(enter),
          ...(exit === undefined ? {} : { exit: Number(exit) }),
        },
      ] as const,
  );
  const themeCss = readFileSync(join(SRC_DIR, "styles/theme.css"), "utf8");
  const moduleCss = cssFiles.find(({ path }) =>
    path.endsWith("/ui/motion.css"),
  );
  const motionTokens = (
    JSON.parse(
      readFileSync(
        resolve(SRC_DIR, "../../../.impeccable/design.json"),
        "utf8",
      ),
    ) as {
      extensions: {
        motion: {
          name: string;
          value: string;
          easing: string;
          exit?: { value: string };
        }[];
      };
    }
  ).extensions.motion;
  const token = (name: string) =>
    motionTokens.find((entry) => entry.name === name);
  const ms = (value: string | undefined) =>
    value === undefined ? undefined : Number.parseInt(value, 10);

  it("flags motion in a class, a style and a stylesheet", () => {
    expect(
      motionUtilities(
        'className="motion-safe:transition-opacity motion-safe:animate-pulse transition-none"',
      ),
    ).toEqual(["motion-safe:transition-opacity", "motion-safe:animate-pulse"]);
    expect(
      cssMotion(
        `${NO_PREFERENCE} { .a { animation: x 1s; } } .b { transition: none; }`,
      ).map(({ text }) => text),
    ).toEqual(["animation: x 1s"]);
    expect(
      infiniteCssRules(
        ".a { animation: x 1s infinite; } .b { animation: y 1s; }",
      ),
    ).toEqual([".a"]);
    expect(
      "animation: x 150ms 1.5s var(--motion-float-in) 4px 0.97".match(
        LITERAL_DURATION,
      ),
    ).toEqual(["150ms", "1.5s"]);
  });

  it("no source outside the motion module declares motion, but the hover helper and the spinner", () => {
    const offenders = outsideModule(files)
      .filter(
        ({ path }) =>
          !path.endsWith(SPINNER_FILE) && !path.endsWith(HOVER_HELPER),
      )
      .flatMap(({ path, source }) =>
        [...motionUtilities(source), ...motionStyles(source)].map(
          (token) => `${path.slice(SRC_DIR.length)}: ${token}`,
        ),
      );

    expect(offenders).toEqual([]);
  });

  it("no stylesheet outside the motion module declares motion", () => {
    const offenders = outsideModule(cssFiles).flatMap(({ path, source }) =>
      cssMotion(source).map(
        ({ text }) => `${path.slice(SRC_DIR.length)}: ${text}`,
      ),
    );

    expect(offenders).toEqual([]);
  });

  it("only the spinner and the skeleton loop forever", () => {
    const utilities = files.flatMap(({ path, source }) =>
      [...withoutComments(source).matchAll(INFINITE_UTILITY)].map(
        (match) => `${path.slice(SRC_DIR.length)}: ${match[0]}`,
      ),
    );
    const rules = cssFiles.flatMap(({ path, source }) =>
      infiniteCssRules(source).map(
        (selector) => `${path.slice(SRC_DIR.length)}: ${selector}`,
      ),
    );

    expect(utilities).toEqual([`${SPINNER_FILE}: animate-spin`]);
    expect(rules).toEqual(["/ui/motion.css: .skeleton-shimmer"]);
  });

  it("write-pulse rings as often as design.json says, three times", () => {
    const rings = [
      ...withoutComments(moduleCss?.source ?? "").matchAll(
        /\[data-motion="write-pulse"\][^{}]*\{([^{}]*)\}/g,
      ),
    ].flatMap((match) =>
      [
        ...(match[1] ?? "").matchAll(
          /animation:[^;]*?\s(\d+|infinite)(?![\w.%-])/g,
        ),
      ].map((count) => count[1]),
    );
    const iterations = (
      token("write-pulse") as { iterations?: number } | undefined
    )?.iterations;

    expect(iterations).toBe(3);
    expect(rings).toEqual([String(iterations)]);
  });

  it("the motion module takes every duration from a token", () => {
    expect(moduleCss).toBeDefined();
    expect(
      withoutComments(moduleCss?.source ?? "").match(LITERAL_DURATION),
    ).toBeNull();
  });

  it("DESIGN.md names every motion with its token duration", () => {
    const designMd = readFileSync(
      resolve(SRC_DIR, "../../../DESIGN.md"),
      "utf8",
    );
    const missing = moduleDurations.flatMap(([name, { enter, exit }]) => {
      const timing = designMd.match(
        new RegExp(`\\*\\*${name}\\*\\* \\(([^)]*)\\)`),
      )?.[1];
      const durations = exit === undefined ? [enter] : [enter, exit];
      return timing !== undefined &&
        durations.every((ms) => timing.includes(`${ms}ms`))
        ? []
        : [`${name} ${durations.map((ms) => `${ms}ms`).join("/")}`];
    });

    expect(missing).toEqual([]);
  });

  it("the module lists all eleven motions", () => {
    expect(moduleDurations.map(([name]) => name)).toEqual([
      "row-settle",
      "write-pulse",
      "row-arrive",
      "pane-enter",
      "count-roll",
      "float-in",
      "toast-in",
      "press",
      "dialog-enter",
      "notice-in",
      "connect-land",
    ]);
  });

  it("connect-land's two parts end together, in theme.css and design.json", () => {
    const parts = (
      token("connect-land") as
        | { parts?: { notice: string; block: string; blockDelay: string } }
        | undefined
    )?.parts;

    expect(parts).toEqual({
      notice: "240ms",
      block: "180ms",
      blockDelay: "60ms",
    });
    expect(themeCss).toContain("--motion-connect-land: 240ms;");
    expect(themeCss).toContain("--motion-connect-land-block: 180ms;");
    expect(themeCss).toContain("--motion-connect-land-block-delay: 60ms;");
  });

  it("press keeps the hover colour fade beside its scale", () => {
    const hoverHelper = readFileSync(
      join(SRC_DIR, "ui/hover-transition.ts"),
      "utf8",
    );
    const hoverProperties =
      hoverHelper.match(/transition-\[([^\]]+)\]/)?.[1]?.split(",") ?? [];
    const pressProperties = [
      ...withoutComments(moduleCss?.source ?? "").matchAll(
        /\[data-motion="press"\]\s*\{([^{}]*)\}/g,
      ),
    ].flatMap(
      ([, body]) =>
        (body ?? "")
          .match(/transition-property:([^;]*)/)?.[1]
          ?.split(",")
          .map((property) => property.trim()) ?? [],
    );

    expect(hoverHelper).toContain(
      `duration-${Number.parseInt(token("quick")?.value ?? "", 10)} `,
    );
    expect(hoverHelper).toContain(`motion-safe:${token("quick")?.easing}"`);
    expect(hoverProperties).not.toEqual([]);
    expect(pressProperties).toEqual([...hoverProperties, "transform"]);
  });

  it.each(moduleDurations)(
    "%s lasts as long in the module, theme.css and design.json",
    (name, duration) => {
      expect(duration).toEqual({
        enter: ms(token(name)?.value),
        ...(token(name)?.exit ? { exit: ms(token(name)?.exit?.value) } : {}),
      });
      expect(themeCss).toMatch(
        new RegExp(`--motion-${name}:\\s*${duration.enter}ms;`),
      );
      if (duration.exit !== undefined) {
        expect(themeCss).toMatch(
          new RegExp(`--motion-${name}-exit:\\s*${duration.exit}ms;`),
        );
      }
    },
  );

  it("row-arrive's whole sequence lasts as long in the module, theme.css and design.json", () => {
    const sequence = readFileSync(join(SRC_DIR, "ui/motion.ts"), "utf8").match(
      /"row-arrive": \{ enter: \d+, sequence: (\d+) \}/,
    )?.[1];
    const entry = motionTokens.find(({ name }) => name === "row-arrive") as
      | { sequence?: string }
      | undefined;

    expect(Number(sequence)).toBe(ms(entry?.sequence));
    expect(themeCss).toMatch(
      new RegExp(`--motion-row-arrive-sequence:\\s*${sequence}ms;`),
    );
  });

  it("every exit leaves on the ease-out exit curve, never ease-in", () => {
    const exits = motionTokens.flatMap((entry) =>
      entry.exit === undefined
        ? []
        : [[entry.name, (entry.exit as { easing?: string }).easing]],
    );

    expect(token("ease-exit")?.easing).toBe("cubic-bezier(0.23, 1, 0.32, 1)");
    expect(exits).toEqual([
      ["pane-enter", "cubic-bezier(0.23, 1, 0.32, 1)"],
      ["float-in", "cubic-bezier(0.23, 1, 0.32, 1)"],
      ["toast-in", "cubic-bezier(0.23, 1, 0.32, 1)"],
    ]);
    expect(JSON.stringify(motionTokens)).not.toContain('"ease-in"');
  });

  it.each(["ease-enter", "ease-exit"])(
    "--motion-%s is the easing in design.json",
    (name) => {
      const easing = token(name)?.easing ?? "missing";

      expect(themeCss).toContain(`--motion-${name}: ${easing};`);
    },
  );

  it("the named motions' keyframes animate opacity, transform and the glow's background only", () => {
    const animated = [
      ...withoutComments(moduleCss?.source ?? "").matchAll(
        /@keyframes ([a-z-]+) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g,
      ),
    ]
      .filter(([, name]) => !name?.startsWith("connect-gate-"))
      .flatMap(([, name, body]) =>
        [...(body ?? "").matchAll(/([a-z-]+):/g)].map(
          ([, property]) => `${name}: ${property}`,
        ),
      )
      .filter(
        (entry) =>
          !/: (?:opacity|transform)$/.test(entry) &&
          entry !== "row-settle-glow: background-color",
      );

    expect(animated).toEqual([]);
  });

  it("motion.css takes every easing from a token", () => {
    const literal = [
      ...withoutComments(moduleCss?.source ?? "").matchAll(
        /(?:animation|transition)[a-z-]*:([^;{}]*)/g,
      ),
    ].flatMap(
      ([, value]) =>
        (value ?? "").match(
          /(?<![\w-])(?:ease(?:-in|-out|-in-out)?|linear|cubic-bezier\([^)]*\)|steps\([^)]*\))(?![\w-])/g,
        ) ?? [],
    );

    expect(literal).toEqual([]);
  });

  it("float-in enters on every open, a tooltip's delayed and instant open too", () => {
    const enters = [
      ...withoutComments(moduleCss?.source ?? "").matchAll(
        /([^{}]+)\{[^{}]*animation:\s*float-in\s[^{}]*\}/g,
      ),
    ].flatMap(([, selectors]) =>
      (selectors ?? "").split(",").map((selector) => selector.trim()),
    );

    expect(enters).toEqual([
      '[data-motion="float-in"][data-state="open"]',
      '[data-motion="float-in"][data-state="delayed-open"]',
      '[data-motion="float-in"][data-state="instant-open"]',
    ]);
  });

  it.each(
    [...themeCss.matchAll(/--motion-([a-z-]+)-ease:\s*([^;]+);/g)].map(
      ([, name, easing]) => [name ?? "", easing ?? ""] as const,
    ),
  )("--motion-%s-ease is %s's easing in design.json", (name, easing) => {
    expect(token(name)?.easing).toBe(easing);
  });

  it("no file but the motion module marks an element's motion", () => {
    const offenders = outsideModule([...files, ...cssFiles])
      .filter(({ source }) => source.includes("data-motion="))
      .map(({ path }) => path.slice(SRC_DIR.length));

    expect(offenders).toEqual([]);
  });
});

describe("row-settle parts", () => {
  const themeCss = readFileSync(join(SRC_DIR, "styles/theme.css"), "utf8");
  const rowSettle = (
    JSON.parse(
      readFileSync(
        resolve(SRC_DIR, "../../../.impeccable/design.json"),
        "utf8",
      ),
    ) as {
      extensions: {
        motion: { name: string; parts?: Record<string, string> }[];
      };
    }
  ).extensions.motion.find((entry) => entry.name === "row-settle");

  it.each([
    ["word", 140],
    ["dot", 300],
  ])(
    "--motion-row-settle-%s lasts %ims in theme.css and design.json",
    (part, value) => {
      expect(Number.parseInt(rowSettle?.parts?.[part] ?? "", 10)).toBe(value);
      expect(themeCss).toMatch(
        new RegExp(`--motion-row-settle-${part}:\\s*${value}ms;`),
      );
    },
  );
});

// Light green and amber 11 miss 4.5:1 (#1086), so step 11 colours only a glyph:
// aria-hidden, role="img", or a MARK constant.
const STEP_ELEVEN = /text-(?:green|amber)-11\b/;
const OPENING_TAG = /<[A-Za-z]/;
const CLOSES_TAG = /<\/|\/>/;
const MARK_CONTEXT = /aria-hidden="true"|role="img"|\bglyph:|const \w*MARK\w*/;

function wordsOnStepEleven(source: string): string[] {
  const lines = source.split("\n");
  return lines.flatMap((line, index) => {
    if (!STEP_ELEVEN.test(line)) return [];
    // From the element's opening tag, or ten lines up when that is nearer.
    const tag = lines.findLastIndex(
      (each, at) => at <= index && OPENING_TAG.test(each),
    );
    const sameElement =
      tag !== -1 &&
      !lines.slice(tag, index).some((each) => CLOSES_TAG.test(each));
    const from = Math.max(0, Math.min(index - 10, sameElement ? tag : index));
    const context = lines.slice(from, index + 1).join("\n");
    return MARK_CONTEXT.test(context) ? [] : [line.trim()];
  });
}

describe("status step 11 marks, never words", () => {
  it("flags a word on step 11 and passes a mark", () => {
    expect(
      wordsOnStepEleven(`const INK = { good: "text-green-11" };
<p className="text-amber-11">Behind</p>
<span aria-hidden="true" className="text-green-11">✓</span>
const MARK = { good: "text-green-11" };
  attention: { glyph: "text-amber-11" },`),
    ).toEqual([
      'const INK = { good: "text-green-11" };',
      '<p className="text-amber-11">Behind</p>',
    ]);
  });

  // #1837: a mark's attributes can push `role="img"` far above its colour.
  it("passes a mark whose role sits anywhere in the same tag", () => {
    const attributes = Array.from(
      { length: 12 },
      (_, index) => `  data-${index}="x"`,
    ).join("\n");
    expect(
      wordsOnStepEleven(`<span
  role="img"
${attributes}
  className="text-amber-11"
>`),
    ).toEqual([]);
  });

  it("flags a word below a closed mark, however near its tag", () => {
    const filler = Array.from({ length: 12 }, () => "  // filler").join("\n");
    expect(
      wordsOnStepEleven(`<span role="img">✓</span>
${filler}
const INK = { good: "text-green-11" };`),
    ).toEqual(['const INK = { good: "text-green-11" };']);
  });

  it("no source file colours a word with green or amber 11", () => {
    const offenders = files.flatMap(({ path, source }) =>
      wordsOnStepEleven(source).map(
        (line) => `${path.slice(SRC_DIR.length)}: ${line}`,
      ),
    );

    expect(offenders).toEqual([]);
  });
});

describe("row density", () => {
  const themeCss = readFileSync(join(SRC_DIR, "styles/theme.css"), "utf8");
  const designJson = JSON.parse(
    readFileSync(resolve(SRC_DIR, "../../../.impeccable/design.json"), "utf8"),
  ) as {
    extensions: {
      densityMeta: Record<string, { value: string }>;
      spacingMeta: Record<string, { value: string }>;
      breakpoints: { name: string; value: string }[];
    };
  };

  it.each([
    ["row", "2rem"],
    ["dialog-row", "2.5rem"],
  ])("--spacing-%s is %s in design.json and theme.css", (name, value) => {
    expect(designJson.extensions.densityMeta[name]?.value).toBe(value);
    expect(themeCss).toMatch(new RegExp(`--spacing-${name}:\\s*${value};`));
  });

  it.each([
    ["dialog-frame", "35rem"],
    ["sidebar", "15.25rem"],
    ["column", "40rem"],
    ["empty-state", "46ch"],
  ])("--container-%s is %s in design.json and theme.css", (name, value) => {
    expect(designJson.extensions.densityMeta[name]?.value).toBe(value);
    expect(themeCss).toContain(`--container-${name}: ${value};`);
  });

  it("the short-window variant starts under 30rem in design.json and theme.css", () => {
    expect(designJson.extensions.breakpoints).toContainEqual({
      name: "short-window",
      value: "30rem",
    });
    expect(themeCss).toMatch(
      /@custom-variant short-window \(@media \(max-height: 30rem\)\);/,
    );
  });

  it("--spacing-dialog is 1.25rem in design.json and theme.css", () => {
    expect(designJson.extensions.spacingMeta.dialog?.value).toBe("1.25rem");
    expect(themeCss).toMatch(/--spacing-dialog:\s*1\.25rem;/);
  });
});
