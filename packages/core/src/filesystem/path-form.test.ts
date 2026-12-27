import { describe, expect, it } from "vitest";
import {
  fromSystem,
  isAbsolute,
  join,
  nameOf,
  parentOf,
  relativeBelow,
  relativeInside,
  resolveIn,
  segmentsOf,
} from "./path-form";

describe("fromSystem on Windows", () => {
  it.each([
    ["C:\\Users\\me\\project", "C:/Users/me/project"],
    ["C:\\Users/me\\project", "C:/Users/me/project"],
    ["C:/Users/me/project", "C:/Users/me/project"],
    ["c:\\Users\\Me", "C:/Users/Me"],
    ["C:\\Users\\me\\", "C:/Users/me"],
    ["C:\\Users\\\\me", "C:/Users/me"],
    ["C:\\", "C:/"],
    ["C:/", "C:/"],
    ["\\\\server\\share\\me", "//server/share/me"],
    ["//server/share/me", "//server/share/me"],
    ["\\\\server\\share\\", "//server/share"],
    ["\\\\?\\C:\\x", "C:/x"],
    ["\\\\?\\c:\\", "C:/"],
    ["\\\\?\\UNC\\server\\share\\x", "//server/share/x"],
    ["C:x", "C:x"],
    ["\\x", "/x"],
    ["\\", "/"],
    ["skills\\tdd", "skills/tdd"],
    ["", ""],
  ])("reads %s as %s", (raw, form) => {
    expect(fromSystem(raw, "win32")).toBe(form);
  });

  it("leaves a path already in the form as it is", () => {
    const form = fromSystem("\\\\?\\UNC\\server\\share\\x", "win32");

    expect(fromSystem(form, "win32")).toBe(form);
  });
});

describe.each(["darwin", "linux"] as const)("fromSystem on %s", (platform) => {
  it.each([
    ["/Users/me/project", "/Users/me/project"],
    ["/Users/me/odd\\name", "/Users/me/odd\\name"],
    ["/Users/me/", "/Users/me"],
    ["/", "/"],
    ["//Users//me", "/Users/me"],
    ["C:\\Users\\me", "C:\\Users\\me"],
    ["C:/Users/me", "C:/Users/me"],
    ["", ""],
  ])("reads %s as %s", (raw, form) => {
    expect(fromSystem(raw, platform)).toBe(form);
  });
});

describe("isAbsolute", () => {
  it.each(["/", "/x", "C:/", "C:/x", "//server/share", "//server/share/x"])(
    "is true for %s",
    (path) => {
      expect(isAbsolute(path)).toBe(true);
    },
  );

  it.each(["", ".", "x", "./x", "../x", "~/x", "C:", "C:x", "C:\\x"])(
    "is false for %s",
    (path) => {
      expect(isAbsolute(path)).toBe(false);
    },
  );
});

describe("join", () => {
  it.each([
    ["/Users/me", ["project", ".git"], "/Users/me/project/.git"],
    ["C:/Users/me", ["project"], "C:/Users/me/project"],
    ["/", ["x"], "/x"],
    ["C:/", ["x"], "C:/x"],
    ["//server/share", ["x"], "//server/share/x"],
    ["C:/Users/me", ["/etc"], "C:/Users/me/etc"],
    ["/Users/me", ["C:/x"], "/Users/me/C:/x"],
    ["/", ["/x"], "/x"],
    ["/Users/me", ["", "./x"], "/Users/me/x"],
    ["/Users/me", ["../you"], "/Users/you"],
    ["C:/x", ["../../.."], "C:/"],
    ["//server/share/x", ["../../.."], "//server/share"],
    ["skills", ["tdd"], "skills/tdd"],
    ["skills", ["../../tdd"], "../tdd"],
    ["/Users/me", ["odd\\name"], "/Users/me/odd\\name"],
  ])("puts below %s the parts %j", (base, parts, joined) => {
    expect(join(base, ...parts)).toBe(joined);
  });
});

describe("resolveIn", () => {
  it.each([
    ["C:/Users/me", "project", "C:/Users/me/project"],
    ["C:/Users/me", "D:/work", "D:/work"],
    ["C:/Users/me", "//server/share/x", "//server/share/x"],
    ["/Users/me", "/etc/../work", "/work"],
    ["/Users/me", ".", "/Users/me"],
    ["C:/Users/me", "C:x", "C:/Users/me/C:x"],
  ])("in %s reads %s as %s", (base, path, resolved) => {
    expect(resolveIn(base, path)).toBe(resolved);
  });
});

describe("relativeInside", () => {
  it.each([
    ["/Users/me", "/Users/me/dev/repo", "dev/repo"],
    ["C:/Users/me", "C:/Users/me/dev", "dev"],
    ["//server/share", "//server/share/x/y", "x/y"],
    ["/", "/x", "x"],
    ["C:/", "C:/x", "x"],
    ["/Users/me", "/Users/me/..hidden", "..hidden"],
    ["/Users/me", "/Users/me/a/../b", "b"],
  ])("from %s to %s is %s", (root, path, relative) => {
    expect(relativeInside(root, path)).toBe(relative);
  });

  it.each(["/Users/me", "C:/", "/", "//server/share"])(
    "gives an empty text for the root %s itself",
    (root) => {
      expect(relativeInside(root, root)).toBe("");
    },
  );

  it.each([
    ["/Users/me", "/Users"],
    ["/Users/me", "/Users/me-too"],
    ["C:/Users/me", "C:/Users/me-too"],
    ["/Users/me", "/Users/me/../you"],
    ["C:/Users/me", "D:/Users/me/x"],
    ["C:/", "/x"],
    ["/", "C:/x"],
    ["/", "//server/share/x"],
    ["//server/share", "//server/share2/x"],
    ["/Users/me", "me"],
  ])("gives null when %s does not contain %s", (root, path) => {
    expect(relativeInside(root, path)).toBeNull();
  });
});

describe("relativeInside as the inside check", () => {
  const isInside = (path: string, root: string) =>
    relativeInside(root, path) !== null;

  it("accepts the root itself", () => {
    expect(isInside("/home/user", "/home/user")).toBe(true);
  });

  it("accepts a nested child", () => {
    expect(isInside("/home/user/dev/repo", "/home/user")).toBe(true);
  });

  it("rejects a path above the root", () => {
    expect(isInside("/home", "/home/user")).toBe(false);
  });

  it("rejects a sibling that shares the root's name prefix", () => {
    expect(isInside("/home/user-evil", "/home/user")).toBe(false);
  });

  it("rejects an unrelated path", () => {
    expect(isInside("/etc/passwd", "/home/user")).toBe(false);
  });
});

describe("relativeBelow", () => {
  it.each([
    ["/Users/me", "/Users/me/dev/repo", "dev/repo"],
    ["C:/", "C:/x", "x"],
    ["skills", "skills/tdd", "tdd"],
    ["/Users/me", "/Users/me/..hidden", "..hidden"],
  ])("from %s to %s is %s", (root, path, relative) => {
    expect(relativeBelow(root, path)).toBe(relative);
  });

  it.each([
    ["/Users/me", "/Users/me"],
    ["/Users/me", "/Users/me/dev/.."],
    ["C:/", "C:/"],
    ["/Users/me", "/Users"],
    ["/Users/me", "/Users/me-too"],
  ])("gives null when %s does not have %s below it", (root, path) => {
    expect(relativeBelow(root, path)).toBeNull();
  });
});

describe("segmentsOf", () => {
  it.each([
    ["/Users/me/project", ["Users", "me", "project"]],
    ["C:/Users/me", ["C:", "Users", "me"]],
    ["//server/share/x", ["server", "share", "x"]],
    ["skills/tdd", ["skills", "tdd"]],
    ["/Users/me/", ["Users", "me"]],
    ["/Users/odd\\name", ["Users", "odd\\name"]],
    ["/", []],
    ["", []],
  ])("gives every name in %s, a drive or share included", (path, names) => {
    expect(segmentsOf(path)).toEqual(names);
  });
});

describe("parentOf and nameOf", () => {
  it.each([
    ["/Users/me/project", "/Users/me", "project"],
    ["C:/Users/me", "C:/Users", "me"],
    ["C:/x", "C:/", "x"],
    ["/x", "/", "x"],
    ["//server/share/x", "//server/share", "x"],
    ["skills/tdd", "skills", "tdd"],
    ["tdd", ".", "tdd"],
    ["/Users/me/odd\\name", "/Users/me", "odd\\name"],
  ])("split %s", (path, parent, name) => {
    expect([parentOf(path), nameOf(path)]).toEqual([parent, name]);
  });

  it.each([
    ["/", ""],
    ["C:/", ""],
    ["//server/share", "share"],
  ])("give the root %s itself as its parent", (root, name) => {
    expect([parentOf(root), nameOf(root)]).toEqual([root, name]);
  });
});
