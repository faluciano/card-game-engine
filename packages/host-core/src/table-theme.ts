// ─── Table Theme ───────────────────────────────────────────────────
// Crafted tabletop surface palettes derived from ruleset `ui.tableColor`.
// Shared by the Android TV host, browser display, and phone controller so
// every device feels seated around the same physical table.

import type { UIConfig } from "@card-engine/shared";

export interface TableTheme {
  readonly id: string;
  /** Warm lit center of the playing felt / wood surface. */
  readonly surfaceCenter: string;
  /** Mid-tone table body. */
  readonly surfaceMid: string;
  /** Deep shadowed perimeter near the table rail. */
  readonly surfaceEdge: string;
  /** Outer molded table rail color. */
  readonly railOuter: string;
  /** Inner bevel of the table rail. */
  readonly railInner: string;
  /** Subtle metallic pinstripe trim inlaid into the felt. */
  readonly railTrim: string;
  /** Soft translucent overhead lamp glow over the center felt. */
  readonly spotlightGlow: string;
  /** Translucent zone well fill sitting on top of the felt. */
  readonly zoneBg: string;
  /** Subtle border around card zones. */
  readonly zoneBorder: string;
  /** Highlight glow for active turn / winning moments. */
  readonly accentGlow: string;
}

const FELT_GREEN_THEME: TableTheme = {
  id: "felt_green",
  surfaceCenter: "#1c5438",
  surfaceMid: "#113724",
  surfaceEdge: "#081b12",
  railOuter: "#3b2314",
  railInner: "#26150c",
  railTrim: "#d9b763",
  spotlightGlow: "rgba(231, 194, 106, 0.14)",
  zoneBg: "rgba(7, 22, 15, 0.44)",
  zoneBorder: "rgba(217, 183, 99, 0.22)",
  accentGlow: "rgba(231, 194, 106, 0.42)",
};

const WOOD_THEME: TableTheme = {
  id: "wood",
  surfaceCenter: "#4a3020",
  surfaceMid: "#301d12",
  surfaceEdge: "#180d08",
  railOuter: "#26160d",
  railInner: "#1b0f09",
  railTrim: "#d2a256",
  spotlightGlow: "rgba(255, 211, 140, 0.14)",
  zoneBg: "rgba(20, 11, 6, 0.45)",
  zoneBorder: "rgba(210, 162, 86, 0.24)",
  accentGlow: "rgba(231, 194, 106, 0.42)",
};

const DARK_THEME: TableTheme = {
  id: "dark",
  surfaceCenter: "#1d2638",
  surfaceMid: "#111723",
  surfaceEdge: "#080b11",
  railOuter: "#222938",
  railInner: "#141924",
  railTrim: "#c8a962",
  spotlightGlow: "rgba(124, 77, 255, 0.16)",
  zoneBg: "rgba(9, 13, 20, 0.52)",
  zoneBorder: "rgba(160, 178, 208, 0.2)",
  accentGlow: "rgba(231, 194, 106, 0.38)",
};

/**
 * Resolves the physical tabletop palette from a ruleset's UI config.
 * Unknown or missing configs default to the classic emerald casino felt.
 */
export function resolveTableTheme(ui: UIConfig | undefined): TableTheme {
  if (!ui) return FELT_GREEN_THEME;
  switch (ui.tableColor) {
    case "felt_green":
      return FELT_GREEN_THEME;
    case "wood":
      return WOOD_THEME;
    case "dark":
      return DARK_THEME;
    case "custom":
      if (ui.customColor) {
        return {
          ...DARK_THEME,
          id: "custom",
          surfaceCenter: ui.customColor,
          surfaceMid: ui.customColor,
        };
      }
      return FELT_GREEN_THEME;
    default:
      return FELT_GREEN_THEME;
  }
}
