import { describe, expect, it } from "vitest";
import { pasteScript, valueScript } from "../../scripts/cockpit-paste.mjs";

type Field = {
  value: string;
  focused: boolean;
  pasted: string | null;
  focus: () => void;
  dispatchEvent: (event: { data: string }) => boolean;
};

function runIn(found: boolean, handlerTakesIt: boolean) {
  const field: Field = {
    value: "old",
    focused: false,
    pasted: null,
    focus() {
      this.focused = true;
    },
    dispatchEvent(event) {
      this.pasted = event.data;
      if (handlerTakesIt) this.value = "drafted";
      return !handlerTakesIt;
    },
  };
  const inserted: string[] = [];
  const asked: string[] = [];
  const document = {
    querySelector: (selector: string) => {
      asked.push(selector);
      return found ? field : null;
    },
    execCommand: (_command: string, _ui: boolean, text: string) => {
      inserted.push(text);
      field.value += text;
    },
  };
  class DataTransfer {
    data = "";
    setData(_type: string, text: string) {
      this.data = text;
    }
  }
  class ClipboardEvent {
    data: string;
    constructor(_type: string, init: { clipboardData: DataTransfer }) {
      this.data = init.clipboardData.data;
    }
  }
  const run = (script: string) =>
    new Function(
      "document",
      "DataTransfer",
      "ClipboardEvent",
      `return ${script};`,
    )(document, DataTransfer, ClipboardEvent);
  return (selector: string, text: string) => ({
    pasted: run(pasteScript(selector, text)),
    value: run(valueScript(selector)),
    field,
    inserted,
    asked,
  });
}

describe("pasteScript", () => {
  it("hands the text to the field's paste handler and gives the value it left", () => {
    const text = '---\ndescription: "Review"\n---\nGo.\n';
    const run = runIn(true, true)("[role=dialog] textarea", text);

    expect(run.asked).toEqual([
      "[role=dialog] textarea",
      "[role=dialog] textarea",
    ]);
    expect(run.field.focused).toBe(true);
    expect(run.field.pasted).toBe(text);
    expect(run.inserted).toEqual([]);
    expect(run.value).toBe("drafted");
  });

  it("inserts the text as the browser would when no handler takes the paste", () => {
    const run = runIn(true, false)("textarea", "Go.");

    expect(run.inserted).toEqual(["Go."]);
    expect(run.value).toBe("oldGo.");
  });

  it("gives null when nothing matches", () => {
    const run = runIn(false, false)("textarea.missing", "Go.");
    expect(run.pasted).toBeNull();
    expect(run.value).toBeNull();
  });
});
