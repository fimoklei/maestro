import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { browserSession, runBrowserCheck } from "./browser-check.mjs";
import { centreScript } from "./cockpit-hover.mjs";

const USAGE =
  'pnpm motion:filmstrip --url <page> --steps \'<json [[agent-browser args], ...]>\' --out <dir> [--name <prefix>] [--reduced] [--video]; a step ["hold","<selector>"] holds the pointer down on that element';
const FRACTIONS = [0, 0.25, 0.5, 1];
const SETTLE_MS = 1500;
const PAGE_READY =
  'document.readyState === "complete" && document.body.innerText.trim() !== ""';
const READ_AFTER_MS = 100;
const VIDEO_TAIL_MS = 800;
const FLAGS = new Set(["--reduced", "--video"]);
const VALUED = new Set(["--url", "--steps", "--out", "--name"]);

function isSteps(value) {
  return (
    Array.isArray(value) &&
    value.every(
      (step) =>
        Array.isArray(step) &&
        step.length > 0 &&
        step.every((part) => typeof part === "string"),
    )
  );
}

export function parseArgs(argv) {
  const given = {};
  const flags = new Set();
  for (let index = 0; index < argv.length; index++) {
    const option = argv[index];
    if (FLAGS.has(option)) flags.add(option);
    else if (VALUED.has(option) && index + 1 < argv.length)
      given[option] = argv[++index];
    else throw new Error(`unknown option ${option}: ${USAGE}`);
  }
  for (const required of ["--url", "--steps", "--out"]) {
    if (given[required] === undefined)
      throw new Error(`give ${required}: ${USAGE}`);
  }
  let steps;
  try {
    steps = JSON.parse(given["--steps"]);
  } catch {
    steps = null;
  }
  if (!isSteps(steps))
    throw new Error(
      `--steps takes a JSON list of agent-browser argument lists, such as '[["hover","button"],["mouse","down"]]'`,
    );
  return {
    url: given["--url"],
    steps,
    out: given["--out"],
    name: given["--name"] ?? "motion",
    reduced: flags.has("--reduced"),
    video: flags.has("--video"),
  };
}

const ANIMATIONS = `[...new Set([...(window.__filmstrip ?? []), ...document.getAnimations()])]`;

export const captureScript = `(() => {
  const seen = new Set(document.getAnimations());
  const held = new Set();
  window.__filmstrip = held;
  const isMotionHeld = () => [...held].some((animation) => animation.animationName !== undefined);
  const schedule = window.setTimeout.bind(window);
  window.setTimeout = (run, delay, ...given) =>
    schedule(() => { if (!isMotionHeld()) run(...given); }, delay);
  const hold = () => {
    for (const animation of document.getAnimations()) {
      if (seen.has(animation)) continue;
      seen.add(animation);
      held.add(animation);
      if (Number.isFinite(animation.effect?.getTiming().iterations)) animation.pause();
    }
  };
  for (const type of ["animationstart", "transitionrun"]) document.addEventListener(type, hold, true);
  const tick = () => { hold(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return true;
})()`;

export const readScript = `${ANIMATIONS}.map((animation) => {
  const timing = animation.effect.getTiming();
  const keyframes = animation.effect.getKeyframes();
  const target = animation.effect.target;
  const data = [...target.attributes]
    .filter((attribute) => attribute.name.startsWith("data-"))
    .map((attribute) => \`[\${attribute.name}="\${attribute.value}"]\`)
    .join("");
  const keyframeEasing = keyframes[0]?.easing;
  return {
    target: target.tagName.toLowerCase() + data,
    name: animation.animationName ?? (animation.transitionProperty === undefined ? "animation" : "transition: " + animation.transitionProperty),
    duration: timing.duration,
    delay: timing.delay,
    iterations: Number.isFinite(timing.iterations) ? timing.iterations : "Infinity",
    easing: keyframeEasing !== undefined && keyframeEasing !== "linear" ? keyframeEasing : timing.easing,
    properties: [...new Set(keyframes.flatMap((keyframe) => Object.keys(keyframe)))].filter(
      (key) => !["offset", "computedOffset", "easing", "composite"].includes(key),
    ),
  };
})`;

export function seekScript(fraction) {
  return `${ANIMATIONS}.forEach((animation) => {
  const timing = animation.effect.getTiming();
  if (!Number.isFinite(timing.iterations)) return;
  const total = timing.delay + timing.duration * timing.iterations;
  animation.pause();
  animation.currentTime = ${fraction} >= 1 ? total - 1 : total * ${fraction};
})`;
}

export function summaryLines(readings) {
  if (readings.length === 0) return ["(no animation)"];
  return readings.map(
    ({ name, duration, easing, properties, target, iterations }) =>
      [
        name,
        `${duration}ms${iterations === 1 ? "" : ` x${iterations}`}`,
        easing,
        properties.join(", "),
        target,
      ].join("  "),
  );
}

function filmstrip(browse, { url, steps, out, name, reduced, video }) {
  const run = ([command, ...args]) => {
    if (command !== "hold") return browse(command, ...args);
    const point = JSON.parse(browse("eval", centreScript(args[0])));
    if (point === null) throw new Error(`nothing matches ${args[0]}`);
    browse("mouse", "move", "0", "0");
    browse("mouse", "move", String(point[0]), String(point[1]));
    return browse("mouse", "down");
  };
  const openFresh = () => {
    browse("open", "about:blank");
    browse("set", "media", "light", ...(reduced ? ["reduced-motion"] : []));
    browse("open", url);
    browse("wait", "--fn", PAGE_READY);
    browse("wait", String(SETTLE_MS));
  };

  try {
    browse("close");
  } catch {}

  try {
    openFresh();
    browse("eval", captureScript);
    for (const step of steps) run(step);
    browse("wait", String(READ_AFTER_MS));
    const readings = JSON.parse(browse("eval", readScript));
    const frames = FRACTIONS.map((fraction) => {
      browse("eval", seekScript(fraction));
      const path = join(
        out,
        `${name}-${String(fraction * 100).padStart(3, "0")}.png`,
      );
      browse("screenshot", path);
      return path;
    });
    writeFileSync(
      join(out, `${name}.json`),
      `${JSON.stringify({ url, steps, reduced, readings, frames }, null, 2)}\n`,
    );
    console.log(summaryLines(readings).join("\n"));
    for (const frame of frames) console.log(frame);

    if (video) {
      const longest = Math.max(
        0,
        ...readings
          .filter(({ iterations }) => iterations !== "Infinity")
          .map(
            ({ delay, duration, iterations }) => delay + duration * iterations,
          ),
      );
      const file = join(out, `${name}.webm`);
      openFresh();
      browse("record", "start", file, "--fps", "60");
      for (const step of steps) run(step);
      browse("wait", String(Math.ceil(longest) + VIDEO_TAIL_MS));
      browse("record", "stop");
      console.log(file);
    }
  } finally {
    try {
      browse("close");
    } catch {}
  }
}

function main(argv) {
  return runBrowserCheck(
    "motion:filmstrip",
    browserSession("filmstrip"),
    ({ browse, fail }) => {
      let options;
      try {
        options = parseArgs(argv);
        options.out = resolve(options.out);
        mkdirSync(options.out, { recursive: true });
      } catch (error) {
        fail(error.message);
      }
      if (
        options.video &&
        spawnSync("ffmpeg", ["-version"]).error !== undefined
      )
        fail(
          "--video needs ffmpeg, and it is not on the PATH: install it (Windows: `winget install Gyan.FFmpeg`, macOS: `brew install ffmpeg`), then open a new shell",
        );
      filmstrip(browse, options);
    },
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
