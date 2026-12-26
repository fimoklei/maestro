import { homedir } from "node:os";
import { describe, expect, it } from "vitest";
import {
  resolveApmGlobalRoot,
  resolveApmScratchCwd,
  resolveMaestroConfigPath,
} from "./home-directory";

const osHome = homedir().replaceAll("\\", "/");
const { platform } = process;

describe("resolveMaestroConfigPath", () => {
  it("uses MAESTRO_HOME when it is set", () => {
    expect(
      resolveMaestroConfigPath({ MAESTRO_HOME: "/tmp/sandbox" }, platform),
    ).toBe("/tmp/sandbox/config.json");
  });

  it("falls back to ~/.maestro when MAESTRO_HOME is unset", () => {
    expect(resolveMaestroConfigPath({}, platform)).toBe(
      `${osHome}/.maestro/config.json`,
    );
  });
});

describe("resolveApmScratchCwd", () => {
  it("sits under MAESTRO_HOME when set", () => {
    expect(
      resolveApmScratchCwd({ MAESTRO_HOME: "/sandbox/.maestro" }, platform),
    ).toBe("/sandbox/.maestro/.apm-scratch");
  });

  it("falls back to ~/.maestro when MAESTRO_HOME is unset", () => {
    expect(resolveApmScratchCwd({}, platform)).toBe(
      `${osHome}/.maestro/.apm-scratch`,
    );
  });
});

describe("resolveApmGlobalRoot", () => {
  it("resolves the apm user-scope directory under the home directory", () => {
    expect(resolveApmGlobalRoot({ HOME: "/sandbox/home" }, platform)).toBe(
      "/sandbox/home/.apm",
    );
  });

  it("falls back to the OS home directory when HOME is unset", () => {
    expect(resolveApmGlobalRoot({}, platform)).toBe(`${osHome}/.apm`);
  });
});

describe("folders named by the environment on Windows", () => {
  const env = {
    HOME: "C:\\Users\\me",
    MAESTRO_HOME: "c:\\Users\\me\\.maestro\\",
  };

  it("read with forward slashes", () => {
    expect([
      resolveMaestroConfigPath(env, "win32"),
      resolveApmScratchCwd(env, "win32"),
      resolveApmGlobalRoot(env, "win32"),
    ]).toEqual([
      "C:/Users/me/.maestro/config.json",
      "C:/Users/me/.maestro/.apm-scratch",
      "C:/Users/me/.apm",
    ]);
  });
});
