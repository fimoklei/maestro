import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

const MESSAGE_LIMIT = 6_000;
const ROW_LABELS = Array.from(
  { length: 300 },
  (_, index) => `Row ${index} with a long label`,
);

function failedQueryMessage(): string {
  try {
    screen.getByRole("link", { name: "Missing" });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("the query found the missing link");
}

describe("a failed query on a large screen", () => {
  it("names what it looked for and stays short", () => {
    render(
      <ul>
        {ROW_LABELS.map((label) => (
          <li key={label}>
            <button type="button">{label}</button>
          </li>
        ))}
      </ul>,
    );

    const message = failedQueryMessage();

    expect(message).toContain(
      'Unable to find an accessible element with the role "link"',
    );
    expect(message.length).toBeLessThan(MESSAGE_LIMIT);
  });
});
