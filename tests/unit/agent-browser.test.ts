import { describe, expect, it } from "vitest";
import { findAgentBrowser } from "../../scripts/lib/agent-browser.mjs";

const npm = "C:\\Users\\me\\AppData\\Roaming\\npm";
const inPackage = `${npm}\\node_modules\\agent-browser\\bin\\agent-browser-win32-x64.exe`;
const inPlatformPackage = `${npm}\\node_modules\\agent-browser\\node_modules\\@agent-browser\\cli-win32-x64-msvc\\bin\\agent-browser.exe`;

const findOnWindows = (path: string | undefined, files: string[]) =>
  findAgentBrowser({
    platform: "win32",
    path,
    isFile: (file) => files.includes(file),
  });

describe("finding agent-browser", () => {
  it("takes the program from the npm package on Windows", () => {
    expect(
      findOnWindows(`C:\\Windows;${npm}`, [
        `${npm}\\agent-browser.cmd`,
        inPackage,
        inPlatformPackage,
      ]),
    ).toBe(inPackage);
  });

  it("takes it from the platform package when npm ran no install script", () => {
    expect(findOnWindows(npm, [inPlatformPackage])).toBe(inPlatformPackage);
  });

  it("takes an agent-browser.exe that is on the path itself", () => {
    expect(findOnWindows("D:\\tools", ["D:\\tools\\agent-browser.exe"])).toBe(
      "D:\\tools\\agent-browser.exe",
    );
  });

  it("follows the order of the path", () => {
    expect(
      findOnWindows(`${npm};D:\\tools`, [
        "D:\\tools\\agent-browser.exe",
        inPackage,
      ]),
    ).toBe(inPackage);
  });

  it("never looks in the current folder for an empty path entry", () => {
    expect(findOnWindows(";", ["agent-browser.exe"])).toBeNull();
  });

  it.each([npm, undefined])("finds nothing on Windows with path %s", (path) => {
    expect(findOnWindows(path, [])).toBeNull();
  });

  it("leaves the search to the system on the Mac", () => {
    expect(
      findAgentBrowser({
        platform: "darwin",
        path: "/opt/homebrew/bin",
        isFile: () => false,
      }),
    ).toBe("agent-browser");
  });
});
