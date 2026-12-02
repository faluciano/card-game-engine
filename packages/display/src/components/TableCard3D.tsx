// ─── Table Card 3D (Browser Display) ───────────────────────────────
// Crafted physical playing cards and volumetric 3D card stacks for the
// browser display tabletop. Uses true CSS 3D two-sided faces so flipping
// a card rotates from its ornate gold-filigree back to its ivory face.

import React from "react";
import type { CSSProperties } from "react";
import type { Card } from "@card-engine/shared";
import {
  DEAL_DURATION_MS,
  FLIP_DURATION_MS,
  cardInkColor,
  courtEmblem,
  isCourtRank,
  isRedSuit,
  suitSymbol,
} from "@card-engine/host-core";

export type TableCardSize = "sm" | "md" | "lg";

const SIZE_METRICS: Readonly<
  Record<
    TableCardSize,
    {
      readonly width: number;
      readonly height: number;
      readonly rankSize: number;
      readonly suitSize: number;
      readonly pipSize: number;
      readonly emblemSize: number;
      readonly radius: number;
    }
  >
> = {
  sm: { width: 54, height: 78, rankSize: 14, suitSize: 11, pipSize: 22, emblemSize: 16, radius: 7 },
  md: { width: 66, height: 94, rankSize: 17, suitSize: 13, pipSize: 28, emblemSize: 20, radius: 9 },
  lg: {
    width: 82,
    height: 116,
    rankSize: 21,
    suitSize: 15,
    pipSize: 34,
    emblemSize: 26,
    radius: 11,
  },
};

const cardBackFaceStyle: CSSProperties = {
  borderRadius: "inherit",
  background: "radial-gradient(circle at 30% 22%, #243668 0%, #141d38 58%, #0c1224 100%)",
  border: "1.5px solid rgba(231, 194, 106, 0.7)",
  padding: 5,
  display: "flex",
  boxSizing: "border-box",
  boxShadow: "0 8px 18px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.14)",
};

const cardBackFrameStyle: CSSProperties = {
  flex: 1,
  borderRadius: 4,
  border: "1px solid rgba(231, 194, 106, 0.5)",
  backgroundImage:
    "repeating-linear-gradient(45deg, rgba(231, 194, 106, 0.09) 0px, rgba(231, 194, 106, 0.09) 2px, transparent 2px, transparent 7px), repeating-linear-gradient(-45deg, rgba(231, 194, 106, 0.09) 0px, rgba(231, 194, 106, 0.09) 2px, transparent 2px, transparent 7px)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const cardBackDiamondStyle: CSSProperties = {
  width: 18,
  height: 18,
  borderRadius: 4,
  transform: "rotate(45deg)",
  border: "1px solid rgba(231, 194, 106, 0.72)",
  backgroundColor: "rgba(231, 194, 106, 0.16)",
};

const cornerBase: CSSProperties = {
  position: "absolute",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  lineHeight: 1,
  gap: 1,
  pointerEvents: "none",
};

// ─── True Two-Sided 3D Playing Card ────────────────────────────────

export interface TableCard3DProps {
  readonly card: Card;
  readonly size?: TableCardSize;
  /** Highlights a winning/leading card in War or emphasized center card. */
  readonly highlighted?: boolean;
  /** Runs a smooth 3D deal-in entrance animation. */
  readonly isNew?: boolean;
  readonly dealDelay?: number;
  /** Optional subtle organic resting angle in degrees. */
  readonly angleDeg?: number;
}

export const TableCard3D = React.memo(function TableCard3D({
  card,
  size = "md",
  highlighted = false,
  isNew = false,
  dealDelay = 0,
  angleDeg = 0,
}: TableCard3DProps): React.JSX.Element {
  const m = SIZE_METRICS[size];
  const symbol = suitSymbol(card.suit);
  const inkColor = cardInkColor(card);
  const red = isRedSuit(card.suit);
  const emblem = courtEmblem(card.rank);
  const court = isCourtRank(card.rank);

  const outerStyle: CSSProperties = {
    width: m.width,
    height: m.height,
    borderRadius: m.radius,
    flexShrink: 0,
    position: "relative",
    transform: angleDeg !== 0 ? `rotate(${angleDeg}deg)` : undefined,
    animationDelay: isNew && dealDelay > 0 ? `${dealDelay}ms` : undefined,
    animationDuration: isNew ? `${DEAL_DURATION_MS + 90}ms` : undefined,
  };

  // True 3D flip: rotateY(180deg) shows back, rotateY(0deg) shows face.
  // Because the transition runs whenever card.faceUp toggles, revealing a
  // hole card (e.g. Blackjack dealer) rotates genuinely from back → face!
  const flipperStyle: CSSProperties = {
    transform: card.faceUp ? "rotateY(0deg)" : "rotateY(180deg)",
    transition: `transform ${FLIP_DURATION_MS + 60}ms cubic-bezier(0.22, 1, 0.36, 1)`,
  };

  const frontFaceStyle: CSSProperties = {
    borderRadius: m.radius,
    background: "linear-gradient(155deg, #ffffff 0%, #faf6ee 64%, #eae2d0 100%)",
    border: highlighted ? "2px solid #e7c26a" : "1px solid rgba(25, 25, 35, 0.24)",
    boxShadow: highlighted
      ? "0 12px 26px rgba(0, 0, 0, 0.55), 0 0 22px rgba(231, 194, 106, 0.65)"
      : "0 8px 18px rgba(0, 0, 0, 0.44), 0 1px 2px rgba(0, 0, 0, 0.3)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    boxSizing: "border-box",
  };

  return (
    <div
      data-card-id={card.id}
      className={`table-card-stage${isNew ? " deal-in" : ""}`}
      style={outerStyle}
    >
      <div className="table-card-flipper" style={flipperStyle}>
        {/* Front Face */}
        <div className="table-card-face" style={frontFaceStyle}>
          <div style={{ ...cornerBase, top: 4, left: 5, color: inkColor }}>
            <span style={{ fontSize: m.rankSize, fontWeight: 800, letterSpacing: -0.6 }}>
              {card.rank}
            </span>
            <span style={{ fontSize: m.suitSize }}>{symbol}</span>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              color: inkColor,
              pointerEvents: "none",
            }}
          >
            {court && emblem ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  padding: "3px 6px",
                  borderRadius: 6,
                  border: `1px solid ${red ? "rgba(211, 47, 47, 0.28)" : "rgba(26, 26, 26, 0.2)"}`,
                  backgroundColor: red ? "rgba(211, 47, 47, 0.06)" : "rgba(26, 26, 26, 0.05)",
                }}
              >
                <span style={{ fontSize: m.emblemSize, lineHeight: 1 }}>{emblem}</span>
                <span style={{ fontSize: m.suitSize + 2, lineHeight: 1 }}>{symbol}</span>
              </div>
            ) : (
              <span
                style={{
                  fontSize: m.pipSize,
                  lineHeight: 1,
                  opacity: card.rank === "A" ? 0.96 : 0.84,
                }}
              >
                {symbol}
              </span>
            )}
          </div>

          <div
            style={{
              ...cornerBase,
              bottom: 4,
              right: 5,
              color: inkColor,
              transform: "rotate(180deg)",
            }}
          >
            <span style={{ fontSize: m.rankSize, fontWeight: 800, letterSpacing: -0.6 }}>
              {card.rank}
            </span>
            <span style={{ fontSize: m.suitSize }}>{symbol}</span>
          </div>

          {/* Gloss highlight */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              background:
                "linear-gradient(132deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,0.04) 100%)",
            }}
          />
        </div>

        {/* Back Face */}
        <div className="table-card-face table-card-back" style={cardBackFaceStyle}>
          <div style={cardBackFrameStyle}>
            <div style={cardBackDiamondStyle} />
          </div>
        </div>
      </div>
    </div>
  );
});

// ─── Volumetric 3D Deck Stack ──────────────────────────────────────

export const VolumetricDeck3D = React.memo(function VolumetricDeck3D({
  count,
  size = "md",
}: {
  readonly count: number;
  readonly size?: TableCardSize;
}): React.JSX.Element {
  const m = SIZE_METRICS[size];
  // Scale physical deck thickness with remaining cards (up to 14px)
  const thickness = Math.min(14, Math.max(2, Math.round(count / 4) * 2));

  return (
    <div
      style={{
        position: "relative",
        width: m.width + thickness,
        height: m.height + thickness,
        flexShrink: 0,
      }}
    >
      {/* Layered paper-edge thickness under the top card */}
      <div
        style={{
          position: "absolute",
          top: thickness,
          left: thickness,
          width: m.width,
          height: m.height,
          borderRadius: m.radius,
          background:
            "repeating-linear-gradient(180deg, #dcd6c8 0px, #dcd6c8 1px, #b6ae9d 1px, #b6ae9d 2px)",
          boxShadow: "0 12px 24px rgba(0, 0, 0, 0.58)",
          border: "1px solid rgba(0, 0, 0, 0.35)",
        }}
      />
      {thickness >= 6 && (
        <div
          style={{
            position: "absolute",
            top: Math.round(thickness / 2),
            left: Math.round(thickness / 2),
            width: m.width,
            height: m.height,
            borderRadius: m.radius,
            backgroundColor: "#141d38",
            border: "1px solid rgba(231, 194, 106, 0.4)",
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: m.width,
          height: m.height,
          borderRadius: m.radius,
          ...cardBackFaceStyle,
        }}
      >
        <div style={cardBackFrameStyle}>
          <div style={cardBackDiamondStyle} />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: -8,
          right: -6,
          minWidth: 26,
          height: 26,
          padding: "0 7px",
          borderRadius: 999,
          background: "linear-gradient(135deg, #f3d786 0%, #d4a644 100%)",
          color: "#15120a",
          fontSize: 13,
          fontWeight: 800,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 3px 10px rgba(0, 0, 0, 0.45)",
          zIndex: 5,
        }}
      >
        {count}
      </div>
    </div>
  );
});

// ─── Organic 3D Discard Pile ───────────────────────────────────────

function cardHashAngle(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return ((Math.abs(hash) % 11) - 5) * 1.1; // -5.5° to +5.5°
}

export const DiscardPile3D = React.memo(function DiscardPile3D({
  cards,
  size = "md",
}: {
  readonly cards: readonly Card[];
  readonly size?: TableCardSize;
}): React.JSX.Element {
  const m = SIZE_METRICS[size];
  const topCard = cards[0]!;
  const secondCard = cards[1];
  const thirdCard = cards[2];

  return (
    <div
      style={{
        position: "relative",
        width: m.width + 18,
        height: m.height + 14,
        flexShrink: 0,
      }}
    >
      {thirdCard && (
        <div
          style={{
            position: "absolute",
            top: 8,
            left: 10,
            opacity: 0.55,
            transform: `rotate(${cardHashAngle(thirdCard.id) - 5}deg)`,
          }}
        >
          <TableCard3D card={thirdCard} size={size} />
        </div>
      )}
      {secondCard && (
        <div
          style={{
            position: "absolute",
            top: 4,
            left: 5,
            opacity: 0.8,
            transform: `rotate(${cardHashAngle(secondCard.id) + 4}deg)`,
          }}
        >
          <TableCard3D card={secondCard} size={size} />
        </div>
      )}
      <div
        key={topCard.id}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
        }}
      >
        <TableCard3D
          card={topCard}
          size={size}
          highlighted
          isNew
          angleDeg={cardHashAngle(topCard.id) * 0.6}
        />
      </div>
      <div
        style={{
          position: "absolute",
          top: -8,
          right: -4,
          minWidth: 26,
          height: 26,
          padding: "0 7px",
          borderRadius: 999,
          background: "linear-gradient(135deg, #f3d786 0%, #d4a644 100%)",
          color: "#15120a",
          fontSize: 13,
          fontWeight: 800,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 3px 10px rgba(0, 0, 0, 0.45)",
          zIndex: 6,
        }}
      >
        {cards.length}
      </div>
    </div>
  );
});
