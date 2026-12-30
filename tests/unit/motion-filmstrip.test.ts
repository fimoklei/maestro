import { describe, expect, it } from "vitest";
import {
  captureScript,
  parseArgs,
  readScript,
  seekScript,
  summaryLines,
} from "../../scripts/motion-filmstrip.mjs";

type FakeAnimation = {
  animationName?: string;
  transitionProperty?: string;
  playState: string;
  currentTime: number | null;
  pause: () => void;
  effect: {
    target: { tagName: string; attributes: { name: string; value: string }[] };
    getTiming: () => {
      duration: number;
      delay: number;
      easing: string;
      iterations: number;
    };
    getKeyframes: () => Record<string, unknown>[];
  };
};

function animation(
  overrides: Partial<FakeAnimation> & {
    duration?: number;
    iterations?: number;
    keyframes?: Record<string, unknown>[];
    attributes?: { name: string; value: string }[];
  } = {},
): FakeAnimation {
  const {
    duration = 200,
    iterations = 1,
    keyframes = [
      { offset: 0, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", opacity: "0" },
      { offset: 1, easing: "linear", opacity: "1" },
    ],
    attributes = [{ name: "data-motion", value: "dialog-enter" }],
    ...rest
  } = overrides;
  const self: FakeAnimation = {
    animationName: "dialog-enter",
    playState: "running",
    currentTime: 0,
    pause: () => {
      self.playState = "paused";
    },
    effect: {
      target: { tagName: "DIV", attributes },
      getTiming: () => ({ duration, delay: 0, easing: "linear", iterations }),
      getKeyframes: () => keyframes,
    },
    ...rest,
  };
  return self;
}

function inPage(script: string, animations: FakeAnimation[]) {
  const window: Record<string, unknown> = {
    __filmstrip: animations,
  };
  const document = { getAnimations: () => animations };
  return new Function("window", "document", `return ${script};`)(
    window,
    document,
  );
}

describe("parseArgs", () => {
  it("reads the page, the trigger steps and the output folder", () => {
    expect(
      parseArgs([
        "--url",
        "http://localhost:6006/iframe.html?id=core-motion--dialog-enter",
        "--steps",
        '[["click","button"]]',
        "--out",
        "/tmp/frames",
      ]),
    ).toEqual({
      url: "http://localhost:6006/iframe.html?id=core-motion--dialog-enter",
      steps: [["click", "button"]],
      out: "/tmp/frames",
      name: "motion",
      reduced: false,
      video: false,
    });
  });

  it("takes a name, reduced motion and a video", () => {
    expect(
      parseArgs([
        "--url",
        "http://x",
        "--steps",
        "[]",
        "--out",
        "o",
        "--name",
        "press",
        "--reduced",
        "--video",
      ]),
    ).toMatchObject({
      name: "press",
      reduced: true,
      video: true,
    });
  });

  it.each([
    [["--steps", "[]", "--out", "o"], /--url/],
    [["--url", "http://x", "--out", "o"], /--steps/],
    [["--url", "http://x", "--steps", "[]"], /--out/],
    [["--url", "http://x", "--steps", '"click"', "--out", "o"], /--steps/],
    [["--url", "http://x", "--steps", "[[1]]", "--out", "o"], /--steps/],
    [["--url", "http://x", "--steps", "[]", "--out", "o", "--wat"], /--wat/],
  ])("refuses %j", (argv, message) => {
    expect(() => parseArgs(argv)).toThrow(message);
  });
});

describe("captureScript", () => {
  function capture(started: FakeAnimation[]) {
    const timers: (() => void)[] = [];
    const window = {
      setTimeout: (run: () => void) => timers.push(run),
    } as {
      setTimeout: (run: (word: string) => void, ...rest: unknown[]) => number;
    };
    let nextFrame = () => {};
    const running: FakeAnimation[] = [];
    const document = {
      getAnimations: () => running,
      addEventListener: () => {},
    };
    new Function(
      "window",
      "document",
      "requestAnimationFrame",
      captureScript.replace(/^/, "return "),
    )(window, document, (tick: () => void) => {
      nextFrame = tick;
    });
    const said: string[] = [];
    window.setTimeout((word) => said.push(word), 240, "ended");
    running.push(...started);
    nextFrame();
    for (const run of timers) run();
    return said;
  }

  it("keeps the page from ending a motion that is held for its frames", () => {
    const motion = animation();

    expect(capture([motion])).toEqual([]);
    expect(motion.playState).toBe("paused");
  });

  it("lets the page's timers run while no motion or only a transition is held", () => {
    expect(capture([])).toEqual(["ended"]);
    expect(
      capture([
        animation({ animationName: undefined, transitionProperty: "color" }),
      ]),
    ).toEqual(["ended"]);
  });
});

describe("readScript", () => {
  it("reads each animation's motion, duration, easing and animated properties", () => {
    expect(inPage(readScript, [animation()])).toEqual([
      {
        target: 'div[data-motion="dialog-enter"]',
        name: "dialog-enter",
        duration: 200,
        delay: 0,
        iterations: 1,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        properties: ["opacity"],
      },
    ]);
  });

  it("names a transition by its property and keeps the timing easing when the keyframes are linear", () => {
    const press = animation({
      animationName: undefined,
      transitionProperty: "transform",
      duration: 160,
      keyframes: [
        { offset: 0, easing: "linear", transform: "none" },
        { offset: 1, easing: "linear", transform: "scale(0.97)" },
      ],
      attributes: [
        { name: "data-motion", value: "press" },
        { name: "class", value: "rounded" },
      ],
    });
    press.effect.getTiming = () => ({
      duration: 160,
      delay: 0,
      easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      iterations: 1,
    });

    expect(inPage(readScript, [press])[0]).toMatchObject({
      target: 'div[data-motion="press"]',
      name: "transition: transform",
      easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      properties: ["transform"],
    });
  });

  it("reports an endless loop with Infinity iterations", () => {
    expect(
      inPage(readScript, [
        animation({ iterations: Number.POSITIVE_INFINITY }),
      ])[0].iterations,
    ).toBe("Infinity");
  });
});

describe("seekScript", () => {
  it("pauses each finite animation at the fraction of its run, the end just inside it", () => {
    const dialog = animation({ duration: 200 });
    const spinner = animation({ iterations: Number.POSITIVE_INFINITY });

    inPage(seekScript(0.25), [dialog, spinner]);
    expect([dialog.playState, dialog.currentTime]).toEqual(["paused", 50]);
    expect(spinner.playState).toBe("running");

    inPage(seekScript(1), [dialog]);
    expect(dialog.currentTime).toBe(199);
  });
});

describe("summaryLines", () => {
  it("prints one line per animation: name, duration, easing, properties, target", () => {
    expect(
      summaryLines([
        {
          target: 'div[data-motion="dialog-enter"]',
          name: "dialog-enter",
          duration: 200,
          delay: 0,
          iterations: 1,
          easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
          properties: ["opacity"],
        },
      ]),
    ).toEqual([
      'dialog-enter  200ms  cubic-bezier(0.2, 0.8, 0.2, 1)  opacity  div[data-motion="dialog-enter"]',
    ]);
  });

  it("says when nothing moved", () => {
    expect(summaryLines([])).toEqual(["(no animation)"]);
  });
});
