import { describe, expect, it } from "vitest";
import { WindowsFolderChooser } from "./windows-folder-chooser";

describe("WindowsFolderChooser", () => {
  it("asks Windows to keep the chooser on top while it opens", async () => {
    let script = "";
    const chooser = new WindowsFolderChooser({
      run: async (_file, args) => {
        script = args.at(-1) ?? "";
        return { exitCode: 2, killed: false, stdout: "", stderr: "" };
      },
    });

    await chooser.open("C:\\Projects");

    expect(script).toMatch(
      /\.Add_Tick\(\{[^}]*\$owner\.TopMost = \$true[\s\S]*\.Start\(\)[\s\S]*\.ShowDialog\(\$owner\)/,
    );
  });

  it("hands Windows the start folder in its own form", async () => {
    let start: string | undefined;
    const chooser = new WindowsFolderChooser({
      run: async (_file, _args, { env }) => {
        start = env.MAESTRO_CHOOSER_START;
        return { exitCode: 2, killed: false, stdout: "", stderr: "" };
      },
    });

    await chooser.open("C:/Users/me/project");

    expect(start).toBe("C:\\Users\\me\\project");
  });
});
