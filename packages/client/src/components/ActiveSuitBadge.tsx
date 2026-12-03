// ─── Active Suit Badge ─────────────────────────────────────────────
// High-contrast pill badge showing the currently active suit (e.g. Crazy Eights).
// Uses crisp light ivory for Spades/Clubs so dark suits never disappear
// against the dark tabletop surface.

import type React from "react";
import type { CSSProperties } from "react";
import { SUIT_SYMBOLS, formatSuitName, isRedSuit } from "@card-engine/host-core/catalog";

interface ActiveSuitBadgeProps {
  readonly activeSuit: string; // "hearts" | "diamonds" | "clubs" | "spades" | ""
}

const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  padding: "4px 10px",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "rgba(13, 19, 28, 0.85)",
  border: "1px solid rgba(231, 194, 106, 0.55)",
  fontSize: 12,
  fontWeight: 700,
  animation: "springPop 0.28s ease-out",
  whiteSpace: "nowrap",
  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.35)",
};

const symbolStyle: CSSProperties = {
  fontSize: 15,
  lineHeight: 1,
};

export function ActiveSuitBadge({ activeSuit }: ActiveSuitBadgeProps): React.JSX.Element | null {
  if (!activeSuit) return null;

  const symbol = SUIT_SYMBOLS[activeSuit];
  if (!symbol) return null;

  const red = isRedSuit(activeSuit);
  const color = red ? "var(--color-card-red-bright)" : "var(--color-suit-dark-on-dark)";
  const label = formatSuitName(activeSuit);

  return (
    <div role="img" style={badgeStyle} aria-label={`Active suit: ${label}`}>
      <span style={{ ...symbolStyle, color }}>{symbol}</span>
      <span style={{ color }}>{label}</span>
    </div>
  );
}
