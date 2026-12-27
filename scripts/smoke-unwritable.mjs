import { execFileSync } from "node:child_process";
import { chmodSync, readdirSync } from "node:fs";
import { join } from "node:path";

const EVERYONE = "*S-1-1-0";
const NO_NEW_FOLDER_NO_DELETE = `${EVERYONE}:(DE,DC,AD)`;
const NO_WRITE_NO_DELETE = `${EVERYONE}:(DE,WD,AD)`;

const icacls = (path, ...change) =>
  execFileSync(
    join(process.env.SystemRoot, "System32", "icacls.exe"),
    [path, ...change],
    { stdio: "ignore" },
  );

const contentOf = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true }).map((entry) => ({
    path: join(entry.parentPath, entry.name),
    isFile: entry.isFile(),
  }));

function refuseWindowsWrites(dir) {
  for (const { path, isFile } of [
    ...contentOf(dir),
    { path: dir, isFile: false },
  ])
    icacls(
      path,
      "/deny",
      isFile ? NO_WRITE_NO_DELETE : NO_NEW_FOLDER_NO_DELETE,
    );
}

export async function whileUnwritable(dir, act) {
  const windows = process.platform === "win32";
  try {
    if (windows) refuseWindowsWrites(dir);
    else chmodSync(dir, 0o555);
    await act();
  } finally {
    if (windows) icacls(dir, "/remove:d", EVERYONE, "/T");
    else chmodSync(dir, 0o755);
  }
}
