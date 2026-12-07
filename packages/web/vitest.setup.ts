import { configure, prettyDOM } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";

// findBy*'s 1s default loses to cold module loading in a file's first test.
// Kept under the 20s testTimeout so an absent element still fails the test.
const QUERY_MESSAGE_LIMIT = 3_000;
const QUERY_DOM_LIMIT = 2_000;

configure({
  asyncUtilTimeout: 5_000,
  getElementError: (message, container) => {
    const shown =
      message !== null && message.length > QUERY_MESSAGE_LIMIT
        ? `${message.slice(0, QUERY_MESSAGE_LIMIT)}…`
        : message;
    const error = new Error(
      [shown, prettyDOM(container, QUERY_DOM_LIMIT)]
        .filter(Boolean)
        .join("\n\n"),
    );
    error.name = "TestingLibraryElementError";
    return error;
  },
});

// happy-dom 20 fetches relative URLs from localhost:3000.
// Assigned, not stubbed, so `vi.unstubAllGlobals()` restores this refusal.
globalThis.fetch = () =>
  Promise.reject(
    new TypeError("The web test lane has no network: stub fetch in the test."),
  );

// A test that fakes the clock never hands it to the next one.
afterEach(() => {
  vi.useRealTimers();
});
