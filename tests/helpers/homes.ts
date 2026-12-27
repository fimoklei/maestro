import { sandboxHomeEnv } from "../../scripts/lib/sandbox-home-env.mjs";

const HOMES = {
  macos: {
    system: "a macOS-style home",
    platform: "darwin",
    home: "/Users/me",
    env: { HOME: "/Users/me", MAESTRO_HOME: "/Users/me/.maestro" },
    native: (path: string) => path,
  },
  windows: {
    system: "a Windows-style home",
    platform: "win32",
    home: "C:/Users/me",
    env: {
      ...sandboxHomeEnv("C:\\Users\\me"),
      MAESTRO_HOME: "C:\\Users\\me\\.maestro",
    },
    native: (path: string) => path.replaceAll("/", "\\"),
  },
} as const;

export const homesWith = <Details extends object>(details: {
  macos: Details;
  windows: Details;
}) => [
  { ...HOMES.macos, ...details.macos },
  { ...HOMES.windows, ...details.windows },
];
