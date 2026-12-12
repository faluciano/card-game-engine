// ─── Card Mini (Crafted 3D Playing Card) ───────────────────────────
// Physical playing card component for the phone controller.
// Features dual corner indices, court emblems, warm ivory paper stock,
// ornate gold-filigree card back, and true CSS 3D front/back faces so
// deals and reveals flip cleanly in 3D space.

import type React from "react";
import { useCallback, useState } from "react";
import type { CSSProperties } from "react";
import type { Card, CardInstanceId } from "@card-engine/shared";
import { courtEmblem, isCourtRank, isRedSuit, suitSymbol } from "@card-engine/host-core/catalog";

export type CardMiniSize = "xs" | "sm" | "md" | "lg";

interface CardMiniProps {
  readonly card: Card | null;
  /** Whether this card is currently selected. */
  readonly selected?: boolean;
  /** Called when the card is tapped. Presence enables interactivity. */
  readonly onSelect?: (cardId: CardInstanceId) => void;
  /** Whether this card is playable (satisfies play_card condition). undefined = no filtering. */
  readonly playable?: boolean;
  /** Whether this card should be visually emphasized (e.g. top of discard pile). */
  readonly emphasized?: boolean;
  /** Visual size preset ("md" default, "lg" for the primary 3D hand fan). */
  readonly size?: CardMiniSize;
  /** Plays a 3D deal-flip entrance animation on mount. */
  readonly animateDeal?: boolean;
  /** Optional stagger delay in ms for deal-in animation. */
  readonly dealDelayMs?: number;
  /** Dynamic 3D tilt (degrees) during touch drag or hover. */
  readonly tiltX?: number;
  readonly tiltY?: number;
}

const SIZE_MAP: Readonly<
  Record<
    CardMiniSize,
    {
      readonly width: number;
      readonly height: number;
      readonly rankSize: number;
      readonly cornerSuitSize: number;
      readonly pipSize: number;
      readonly emblemSize: number;
      readonly radius: number;
    }
  >
> = {
  // Other seats' hands in a compact table row (Blackjack).
  xs: {
    width: 38,
    height: 54,
    rankSize: 11,
    cornerSuitSize: 8,
    pipSize: 15,
    emblemSize: 12,
    radius: 5,
  },
  sm: {
    width: 52,
    height: 74,
    rankSize: 13,
    cornerSuitSize: 10,
    pipSize: 20,
    emblemSize: 16,
    radius: 7,
  },
  md: {
    width: 60,
    height: 86,
    rankSize: 15,
    cornerSuitSize: 11,
    pipSize: 24,
    emblemSize: 19,
    radius: 8,
  },
  lg: {
    width: 74,
    height: 106,
    rankSize: 18,
    cornerSuitSize: 13,
    pipSize: 30,
    emblemSize: 24,
    radius: 10,
  },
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

const cardBackPatternStyle: CSSProperties = {
  width: "100%",
  height: "100%",
  borderRadius: "inherit",
  background: "radial-gradient(circle at 30% 25%, #233362 0%, #141d38 58%, #0d1326 100%)",
  border: "1.5px solid rgba(231, 194, 106, 0.65)",
  padding: 4,
  display: "flex",
  alignItems: "stretch",
  justifyContent: "stretch",
  boxShadow: "0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255,255,255,0.12)",
};

const cardBackInnerFrame: CSSProperties = {
  flex: 1,
  borderRadius: 4,
  border: "1px solid rgba(231, 194, 106, 0.45)",
  backgroundImage:
    "repeating-linear-gradient(45deg, rgba(231, 194, 106, 0.08) 0px, rgba(231, 194, 106, 0.08) 2px, transparent 2px, transparent 7px), repeating-linear-gradient(-45deg, rgba(231, 194, 106, 0.08) 0px, rgba(231, 194, 106, 0.08) 2px, transparent 2px, transparent 7px)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const cardBackMedallion: CSSProperties = {
  width: 18,
  height: 18,
  borderRadius: 4,
  transform: "rotate(45deg)",
  border: "1px solid rgba(231, 194, 106, 0.7)",
  backgroundColor: "rgba(231, 194, 106, 0.14)",
};

export function CardMini({
  card,
  selected = false,
  onSelect,
  playable,
  emphasized = false,
  size = "md",
  animateDeal = false,
  dealDelayMs = 0,
  tiltX = 0,
  tiltY = 0,
}: CardMiniProps): React.JSX.Element {
  const [shaking, setShaking] = useState(false);
  const dims = emphasized && size === "md" ? SIZE_MAP.lg : SIZE_MAP[size];

  const handleClick = useCallback(() => {
    if (!card || !onSelect) return;
    if (playable === false) {
      // Physical feedback for tapping a locked/unplayable card
      navigator.vibrate?.([10, 20, 10]);
      setShaking(false);
      requestAnimationFrame(() => setShaking(true));
      return;
    }
    navigator.vibrate?.(10);
    onSelect(card.id);
  }, [card, onSelect, playable]);

  const stageStyle: CSSProperties = {
    width: dims.width,
    height: dims.height,
    borderRadius: dims.radius,
    flexShrink: 0,
    position: "relative",
    animationDelay: animateDeal && dealDelayMs > 0 ? `${dealDelayMs}ms` : undefined,
    cursor: card && onSelect ? (playable === false ? "not-allowed" : "pointer") : undefined,
  };

  // Hidden card (face-down)
  if (!card) {
    return (
      <div
        role="img"
        aria-label="Face-down card"
        className={`card-3d-stage${animateDeal ? " card-deal-in" : ""}`}
        style={stageStyle}
      >
        <div className="card-3d-inner" style={{ transform: "rotateY(180deg)" }}>
          <div className="card-3d-face card-3d-back" style={cardBackPatternStyle}>
            <div style={cardBackInnerFrame}>
              <div style={cardBackMedallion} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isRed = isRedSuit(card.suit);
  const textColor = isRed ? "var(--color-card-red)" : "var(--color-card-black)";
  const symbol = suitSymbol(card.suit);
  const emblem = courtEmblem(card.rank);
  const court = isCourtRank(card.rank);
  const isInteractive = onSelect !== undefined;

  const borderStyle = selected
    ? "2px solid var(--color-gold)"
    : emphasized
      ? "2px solid var(--color-gold)"
      : playable === true
        ? "1.5px solid rgba(40, 205, 110, 0.85)"
        : "1px solid rgba(20, 20, 28, 0.22)";

  const shadowStyle = selected
    ? "0 12px 24px rgba(0, 0, 0, 0.55), 0 0 14px rgba(231, 194, 106, 0.55)"
    : emphasized
      ? "0 8px 18px rgba(0, 0, 0, 0.45), 0 0 10px rgba(231, 194, 106, 0.35)"
      : playable === true
        ? "0 6px 14px rgba(0, 0, 0, 0.42), 0 0 10px rgba(40, 205, 110, 0.28)"
        : "0 4px 10px rgba(0, 0, 0, 0.38)";

  const faceStyle: CSSProperties = {
    borderRadius: dims.radius,
    background: "linear-gradient(155deg, #ffffff 0%, var(--color-card-stock) 65%, #ece5d5 100%)",
    border: borderStyle,
    boxShadow: shadowStyle,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    ...(playable === false ? { filter: "brightness(0.68) saturate(0.55)" } : {}),
  };

  // Subtle glare sheen that reacts to 3D tilt or selection
  const sheenOpacity = selected || Math.abs(tiltX) > 1 || Math.abs(tiltY) > 1 ? 0.32 : 0.14;
  const sheenAngle = 128 + tiltY * 2;
  const sheenStyle: CSSProperties = {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    background: `linear-gradient(${sheenAngle}deg, rgba(255,255,255,${sheenOpacity}) 0%, rgba(255,255,255,0) 48%, rgba(0,0,0,0.04) 100%)`,
  };

  const innerTransform =
    tiltX !== 0 || tiltY !== 0
      ? `rotateX(${tiltX.toFixed(1)}deg) rotateY(${tiltY.toFixed(1)}deg)`
      : undefined;

  const className = [
    "card-3d-stage",
    animateDeal ? "card-deal-in" : "",
    shaking ? "card-shake" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: role/tabIndex/handlers are all gated on isInteractive
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: role is "button" or "img" at runtime, both support aria-label
    <div
      className={className}
      style={stageStyle}
      role={isInteractive ? "button" : "img"}
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={`${card.rank} of ${card.suit}${selected ? " (selected)" : ""}${playable === false ? " (not playable)" : ""}`}
      aria-pressed={isInteractive ? selected : undefined}
      onClick={isInteractive ? handleClick : undefined}
      onAnimationEnd={() => {
        if (shaking) setShaking(false);
      }}
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleClick();
              }
            }
          : undefined
      }
    >
      <div
        className="card-3d-inner"
        style={innerTransform ? { transform: innerTransform } : undefined}
      >
        <div className="card-3d-face" style={faceStyle}>
          {/* Top-left corner index */}
          <div style={{ ...cornerBase, top: 4, left: 5, color: textColor }}>
            <span style={{ fontSize: dims.rankSize, fontWeight: 800, letterSpacing: -0.5 }}>
              {card.rank}
            </span>
            <span style={{ fontSize: dims.cornerSuitSize }}>{symbol}</span>
          </div>

          {/* Centerpiece: court badge or large suit pip */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              color: textColor,
              pointerEvents: "none",
            }}
          >
            {court && emblem ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  padding: "2px 6px",
                  borderRadius: 6,
                  border: `1px solid ${isRed ? "rgba(214, 48, 49, 0.28)" : "rgba(24, 28, 40, 0.2)"}`,
                  backgroundColor: isRed ? "rgba(214, 48, 49, 0.06)" : "rgba(24, 28, 40, 0.05)",
                }}
              >
                <span style={{ fontSize: dims.emblemSize, lineHeight: 1 }}>{emblem}</span>
                <span style={{ fontSize: dims.cornerSuitSize + 2, lineHeight: 1 }}>{symbol}</span>
              </div>
            ) : (
              <span
                style={{
                  fontSize: dims.pipSize,
                  lineHeight: 1,
                  opacity: card.rank === "A" ? 0.95 : 0.82,
                  textShadow:
                    card.rank === "A"
                      ? isRed
                        ? "0 2px 6px rgba(214, 48, 49, 0.25)"
                        : "0 2px 6px rgba(0, 0, 0, 0.18)"
                      : undefined,
                }}
              >
                {symbol}
              </span>
            )}
          </div>

          {/* Bottom-right inverted corner index */}
          <div
            style={{
              ...cornerBase,
              bottom: 4,
              right: 5,
              color: textColor,
              transform: "rotate(180deg)",
            }}
          >
            <span style={{ fontSize: dims.rankSize, fontWeight: 800, letterSpacing: -0.5 }}>
              {card.rank}
            </span>
            <span style={{ fontSize: dims.cornerSuitSize }}>{symbol}</span>
          </div>

          {/* Subtle glossy paper sheen */}
          <div style={sheenStyle} />
        </div>

        {/* True 3D back face visible during flip animations */}
        <div className="card-3d-face card-3d-back" style={cardBackPatternStyle}>
          <div style={cardBackInnerFrame}>
            <div style={cardBackMedallion} />
          </div>
        </div>
      </div>
    </div>
  );
}
