import { previewCloneChild } from "./clone-destination-preview";

describe("previewCloneChild", () => {
  it("names the folder an https GitHub url would clone into", () => {
    expect(previewCloneChild("https://github.com/acme/harness")).toBe(
      "harness",
    );
  });

  it("drops a .git suffix and a trailing slash", () => {
    expect(previewCloneChild("https://github.com/acme/harness.git/")).toBe(
      "harness",
    );
  });

  it("names the folder for the scp-like ssh form", () => {
    expect(previewCloneChild("git@github.com:acme/harness.git")).toBe(
      "harness",
    );
  });

  it("ignores surrounding whitespace", () => {
    expect(previewCloneChild("  https://github.com/o/r  ")).toBe("r");
  });

  it("has nothing to preview for a local path", () => {
    expect(previewCloneChild("/Users/me/harness")).toBeNull();
  });

  it("has nothing to preview for a host Maestro does not clone from", () => {
    expect(previewCloneChild("https://gitlab.com/o/r")).toBeNull();
  });

  it("has nothing to preview for a url that names no repository", () => {
    expect(previewCloneChild("https://github.com/fimoklei")).toBeNull();
    expect(previewCloneChild("https://github.com/")).toBeNull();
  });

  it("has nothing to preview for an empty field", () => {
    expect(previewCloneChild("")).toBeNull();
  });

  // The server refuses both, so no destination is proposed.
  it("has nothing to preview for a url carrying credentials", () => {
    expect(previewCloneChild("https://user:t0ken@github.com/o/r")).toBeNull();
  });

  it("has nothing to preview for a url on a non-default port", () => {
    expect(previewCloneChild("https://github.com:8443/o/r")).toBeNull();
  });

  // The server clones these, so the destination picker must show.
  it("names the folder for an ssh url spelling out the default port", () => {
    expect(previewCloneChild("ssh://github.com:22/o/r.git")).toBe("r");
  });
});
