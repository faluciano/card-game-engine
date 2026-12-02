import { describe, it, expect } from "vitest";
import { resolveTableTheme } from "./table-theme";

describe("resolveTableTheme", () => {
  it("defaults to emerald casino felt when ui config is missing", () => {
    const theme = resolveTableTheme(undefined);
    expect(theme.id).toBe("felt_green");
    expect(theme.surfaceCenter).not.toBe(theme.surfaceEdge);
  });

  it("returns distinct palettes for felt_green, wood, and dark", () => {
    const felt = resolveTableTheme({ layout: "circle", tableColor: "felt_green" });
    const wood = resolveTableTheme({ layout: "circle", tableColor: "wood" });
    const dark = resolveTableTheme({ layout: "circle", tableColor: "dark" });

    expect(felt.id).toBe("felt_green");
    expect(wood.id).toBe("wood");
    expect(dark.id).toBe("dark");
    expect(new Set([felt.surfaceCenter, wood.surfaceCenter, dark.surfaceCenter]).size).toBe(3);
  });

  it("uses customColor when tableColor is custom", () => {
    const theme = resolveTableTheme({
      layout: "grid",
      tableColor: "custom",
      customColor: "#332244",
    });
    expect(theme.id).toBe("custom");
    expect(theme.surfaceCenter).toBe("#332244");
    expect(theme.surfaceMid).toBe("#332244");
  });

  it("falls back to felt_green when customColor is absent", () => {
    expect(resolveTableTheme({ layout: "grid", tableColor: "custom" }).id).toBe("felt_green");
  });
});
