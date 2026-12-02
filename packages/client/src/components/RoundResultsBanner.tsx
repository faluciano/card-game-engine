// ─── Round Results Banner ───────────────────────────────────────────
// Celebratory overlay shown on the phone when a round ends.
// Launches subtle confetti on wins and pops in with spring motion.

import type React from "react";
import type { CSSProperties } from "react";
import { formatScore, getResultConfig } from "../lib/round-results.js";

interface RoundResultsBannerProps {
  readonly result: number;
  readonly playerScore: number;
  readonly opponentScores: readonly { readonly label: string; readonly score: number }[];
  readonly onNewRound: () => void;
  /** A move is in flight: the button is disabled until the table answers. */
  readonly disabled?: boolean;
}

const CONFETTI_PIECES = [
  { left: "10%", delay: "0s", color: "#e7c26a" },
  { left: "22%", delay: "0.15s", color: "#4caf50" },
  { left: "34%", delay: "0.05s", color: "#ff6b6b" },
  { left: "48%", delay: "0.22s", color: "#7c4dff" },
  { left: "62%", delay: "0.1s", color: "#e7c26a" },
  { left: "74%", delay: "0.28s", color: "#4caf50" },
  { left: "86%", delay: "0.12s", color: "#ff6b6b" },
  { left: "16%", delay: "0.35s", color: "#7c4dff" },
  { left: "54%", delay: "0.4s", color: "#f3d786" },
  { left: "80%", delay: "0.3s", color: "#ffffff" },
] as const;

// ─── Styles ────────────────────────────────────────────────────────

const overlayStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: "rgba(5, 10, 14, 0.84)",
  backdropFilter: "blur(6px)",
  zIndex: 1000,
  animation: "fadeIn 0.25s ease-out",
  overflow: "hidden",
};

const cardStyle: CSSProperties = {
  position: "relative",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 18,
  padding: "30px 34px",
  borderRadius: 22,
  background: "linear-gradient(160deg, #1b242f 0%, #111720 100%)",
  border: "1px solid rgba(231, 194, 106, 0.35)",
  boxShadow: "0 18px 48px rgba(0, 0, 0, 0.65)",
  minWidth: 264,
  maxWidth: 340,
  width: "calc(100vw - 32px)",
  boxSizing: "border-box",
  animation: "springPop 0.36s cubic-bezier(0.22, 1, 0.36, 1)",
};

const emojiStyle: CSSProperties = {
  fontSize: 52,
  lineHeight: 1,
};

const scoreSummaryStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 6,
  fontSize: 15,
  color: "var(--color-text-muted)",
};

const buttonStyle: CSSProperties = {
  minHeight: 52,
  minWidth: 188,
  padding: "14px 28px",
  borderRadius: "var(--radius-pill)",
  border: "none",
  fontSize: 16,
  fontWeight: 800,
  cursor: "pointer",
  background: "linear-gradient(135deg, #f3d786 0%, #d4a644 100%)",
  color: "#15120a",
  boxShadow: "0 4px 16px rgba(231, 194, 106, 0.35)",
  transition: "transform 0.1s ease-out",
  marginTop: 4,
};

// ─── Component ─────────────────────────────────────────────────────

export function RoundResultsBanner({
  result,
  playerScore,
  opponentScores,
  onNewRound,
  disabled = false,
}: RoundResultsBannerProps): React.JSX.Element {
  const config = getResultConfig(result);
  const isWin = result > 0;

  const resultLabelStyle: CSSProperties = {
    fontSize: 28,
    fontWeight: 800,
    color: config.color,
    letterSpacing: 0.5,
  };

  return (
    <div style={overlayStyle}>
      {isWin &&
        CONFETTI_PIECES.map((piece) => (
          <span
            key={`${piece.left}-${piece.delay}`}
            aria-hidden="true"
            className="confetti-piece"
            style={{
              left: piece.left,
              animationDelay: piece.delay,
              backgroundColor: piece.color,
            }}
          />
        ))}
      <div style={cardStyle}>
        <span style={emojiStyle}>{config.emoji}</span>
        <span style={resultLabelStyle}>{config.label}</span>
        <div style={scoreSummaryStyle}>
          <span>{formatScore("Your Hand", playerScore)}</span>
          {opponentScores.map(({ label, score }) => (
            <span key={label}>{formatScore(label, score)}</span>
          ))}
        </div>
        <button
          type="button"
          style={disabled ? { ...buttonStyle, opacity: 0.5, cursor: "not-allowed" } : buttonStyle}
          disabled={disabled}
          onClick={() => {
            navigator.vibrate?.(16);
            onNewRound();
          }}
          onPointerDown={(e) => {
            e.currentTarget.style.transform = "scale(0.95)";
          }}
          onPointerUp={(e) => {
            e.currentTarget.style.transform = "scale(1)";
          }}
          onPointerLeave={(e) => {
            e.currentTarget.style.transform = "scale(1)";
          }}
        >
          New Round
        </button>
      </div>
    </div>
  );
}
