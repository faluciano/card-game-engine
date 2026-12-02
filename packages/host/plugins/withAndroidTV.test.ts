import { createRequire } from "node:module";
import { describe, it, expect } from "vitest";

// The plugin is CommonJS, loaded by Expo's config resolution.
const require = createRequire(import.meta.url);
const { mergeConfigChanges, TV_CONFIG_CHANGES } = require("./withAndroidTV.js") as {
  mergeConfigChanges: (existing: string | undefined, required: readonly string[]) => string;
  TV_CONFIG_CHANGES: readonly string[];
};

// ─── TV_CONFIG_CHANGES ─────────────────────────────────────────────

describe("TV_CONFIG_CHANGES", () => {
  it("covers every runtime change a TV makes, so none recreates the activity", () => {
    for (const change of [
      "screenSize",
      "smallestScreenSize",
      "screenLayout",
      "density",
      "orientation",
      "keyboard",
      "keyboardHidden",
      "navigation",
      "uiMode",
    ]) {
      expect(TV_CONFIG_CHANGES).toContain(change);
    }
  });
});

// ─── mergeConfigChanges ────────────────────────────────────────────

describe("mergeConfigChanges", () => {
  it("adds what is missing and keeps what the template already set", () => {
    expect(
      mergeConfigChanges("keyboard|orientation|assetsPaths", [
        "orientation",
        "density",
        "navigation",
      ]),
    ).toBe("keyboard|orientation|assetsPaths|density|navigation");
  });

  it("builds the value when the activity has none", () => {
    expect(mergeConfigChanges(undefined, ["density", "uiMode"])).toBe("density|uiMode");
  });
});
