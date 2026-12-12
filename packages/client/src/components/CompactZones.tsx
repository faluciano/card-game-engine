// ─── Compact Zones ─────────────────────────────────────────────────
// Shared piles rendered as tactile 3D layered stacks:
//  - Discard pile shows stacked card edges with its top card face-up
//    (tap to inspect the full pile)
//  - Draw pile shows a volumetric face-down deck; when drawing is an
//    enabled move, tapping the deck draws directly!

import type React from "react";
import type { CSSProperties } from "react";
import type { Card, FilteredZoneState } from "@card-engine/shared";
import { formatZoneName } from "@card-engine/host-core/catalog";
import { CardMini } from "./CardMini.js";

interface CompactZonesProps {
  readonly discardZone: FilteredZoneState | null;
  /** Visible discard cards; index 0 is the most recently played. */
  readonly discardCards: readonly Card[];
  readonly deckZone: FilteredZoneState | null;
  readonly deckZoneName: string;
  readonly onOpenDiscard: () => void;
  /** When provided, tapping the deck immediately triggers the Draw action. */
  readonly onDrawFromDeck?: () => void;
}

// ─── Styles ────────────────────────────────────────────────────────

const rowStyle: CSSProperties = {
  display: "flex",
  gap: 20,
  justifyContent: "center",
  alignItems: "flex-start",
  flexShrink: 0,
  padding: "4px 0",
};

const zoneStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 4,
};

const labelStyle: CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  color: "rgba(230, 233, 238, 0.7)",
  textTransform: "uppercase",
  letterSpacing: 1,
};

const cardButtonStyle: CSSProperties = {
  position: "relative",
  cursor: "pointer",
  background: "none",
  border: "none",
  padding: 0,
  margin: 0,
  font: "inherit",
  color: "inherit",
  textAlign: "inherit",
};

const stackFrameStyle: CSSProperties = {
  position: "relative",
  width: 66,
  height: 92,
};

const countBadgeStyle: CSSProperties = {
  position: "absolute",
  top: -6,
  right: -8,
  minWidth: 22,
  height: 22,
  borderRadius: "var(--radius-pill)",
  backgroundColor: "var(--color-gold)",
  color: "#111",
  fontSize: 11,
  fontWeight: 800,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "0 5px",
  boxShadow: "0 2px 6px rgba(0, 0, 0, 0.45)",
  zIndex: 6,
};

const subHintStyle: CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  color: "var(--color-gold)",
  background: "none",
  border: "none",
  padding: 0,
  fontFamily: "inherit",
  letterSpacing: 0.3,
};

// With no discard pile and nothing to draw (Blackjack) the deck is just a
// count, so it shrinks to a one-line pill instead of a card stack.
const deckPillRowStyle: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  flexShrink: 0,
};

const deckPillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "3px 10px",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "rgba(10, 16, 22, 0.65)",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  fontSize: 12,
  color: "var(--color-text-muted)",
};

const deckPillCountStyle: CSSProperties = {
  color: "var(--color-text)",
  fontWeight: 700,
};

// ─── Component ─────────────────────────────────────────────────────

export function CompactZones({
  discardZone,
  discardCards,
  deckZone,
  deckZoneName,
  onOpenDiscard,
  onDrawFromDeck,
}: CompactZonesProps): React.JSX.Element | null {
  const discardTopCard = discardCards[0] ?? null;
  const hasDiscard = discardZone != null && discardZone.cardCount > 0;

  if (!hasDiscard && !onDrawFromDeck) {
    if (deckZone == null || deckZone.cardCount === 0) return null;
    return (
      <div style={deckPillRowStyle}>
        <span style={deckPillStyle}>
          {formatZoneName(deckZoneName)}
          <span style={deckPillCountStyle}>{deckZone.cardCount}</span>
        </span>
      </div>
    );
  }

  return (
    <div style={rowStyle}>
      {deckZone != null && deckZone.cardCount > 0 && (
        <div style={zoneStyle}>
          <span style={labelStyle}>{formatZoneName(deckZoneName)}</span>
          {onDrawFromDeck ? (
            <button
              type="button"
              style={cardButtonStyle}
              aria-label={`${formatZoneName(deckZoneName)}, ${deckZone.cardCount} cards. Tap to draw.`}
              onClick={() => {
                navigator.vibrate?.(14);
                onDrawFromDeck();
              }}
            >
              <div style={stackFrameStyle}>
                {deckZone.cardCount >= 3 && (
                  <div style={{ position: "absolute", top: 6, left: 6, opacity: 0.45 }}>
                    <CardMini card={null} size="md" />
                  </div>
                )}
                {deckZone.cardCount >= 2 && (
                  <div style={{ position: "absolute", top: 3, left: 3, opacity: 0.72 }}>
                    <CardMini card={null} size="md" />
                  </div>
                )}
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    borderRadius: 9,
                    boxShadow: "0 0 16px rgba(231, 194, 106, 0.45)",
                  }}
                >
                  <CardMini card={null} size="md" />
                </div>
                <span style={countBadgeStyle}>{deckZone.cardCount}</span>
              </div>
            </button>
          ) : (
            <div style={stackFrameStyle}>
              {deckZone.cardCount >= 3 && (
                <div style={{ position: "absolute", top: 6, left: 6, opacity: 0.45 }}>
                  <CardMini card={null} size="md" />
                </div>
              )}
              {deckZone.cardCount >= 2 && (
                <div style={{ position: "absolute", top: 3, left: 3, opacity: 0.72 }}>
                  <CardMini card={null} size="md" />
                </div>
              )}
              <div style={{ position: "absolute", top: 0, left: 0 }}>
                <CardMini card={null} size="md" />
              </div>
              <span style={countBadgeStyle}>{deckZone.cardCount}</span>
            </div>
          )}
          {onDrawFromDeck && <span style={subHintStyle}>Tap to Draw</span>}
        </div>
      )}

      {discardZone != null && discardZone.cardCount > 0 && (
        <div style={zoneStyle}>
          <span style={labelStyle}>{formatZoneName("discard")}</span>
          <button
            type="button"
            style={cardButtonStyle}
            aria-label={`Discard pile, ${discardZone.cardCount} cards. Tap to view all.`}
            onClick={onOpenDiscard}
          >
            <div style={stackFrameStyle}>
              {discardZone.cardCount >= 3 && (
                <div
                  style={{
                    position: "absolute",
                    top: 4,
                    left: 3,
                    transform: "rotate(-6deg)",
                    opacity: 0.45,
                  }}
                >
                  <CardMini card={discardCards[2] ?? null} size="md" />
                </div>
              )}
              {discardZone.cardCount >= 2 && (
                <div
                  style={{
                    position: "absolute",
                    top: 2,
                    left: 1,
                    transform: "rotate(4deg)",
                    opacity: 0.72,
                  }}
                >
                  <CardMini card={discardCards[1] ?? null} size="md" />
                </div>
              )}
              <div
                key={discardTopCard?.id ?? "empty-discard"}
                style={{ position: "absolute", top: 0, left: 0 }}
              >
                <CardMini
                  card={discardTopCard}
                  size="md"
                  emphasized={discardTopCard != null}
                  animateDeal
                />
              </div>
              <span style={countBadgeStyle}>{discardZone.cardCount}</span>
            </div>
          </button>
          {discardCards.length > 1 && (
            <button
              type="button"
              style={{ ...subHintStyle, cursor: "pointer", textDecoration: "underline" }}
              onClick={onOpenDiscard}
            >
              History ({discardCards.length})
            </button>
          )}
        </div>
      )}
    </div>
  );
}
