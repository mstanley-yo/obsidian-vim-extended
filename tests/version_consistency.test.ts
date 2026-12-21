import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The three version sources must agree before a release: Obsidian reads manifest.json and versions.json,
// npm reads package.json. A mismatch here is a release that Obsidian would install under the wrong version.
const read = (file: string) => JSON.parse(readFileSync(join(__dirname, "..", file), "utf8"));

describe("release versions", () => {
  const manifest = read("manifest.json");
  const pkg = read("package.json");
  const versions: Record<string, string> = read("versions.json");

  it("manifest.json and package.json have the same version", () => {
    expect(manifest.version).toBe(pkg.version);
  });

  it("versions.json maps the current version to the manifest minAppVersion", () => {
    expect(versions[manifest.version]).toBe(manifest.minAppVersion);
  });
});
