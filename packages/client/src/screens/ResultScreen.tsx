// ─── Result Screen ─────────────────────────────────────────────────
// Celebratory game-over screen showing winner status, confetti burst
// for the victor, and crisp final standings.

import type React from "react";
import type { CSSProperties } from "react";
import type { PlayerView } from "@card-engine/shared";

interface ResultScreenProps {
  readonly playerView: PlayerView;
}

const CONFETTI = [
  { left: "8%", delay: "0s", color: "#e7c26a" },
  { left: "20%", delay: "0.18s", color: "#4caf50" },
  { left: "32%", delay: "0.08s", color: "#ff6b6b" },
  { left: "46%", delay: "0.24s", color: "#7c4dff" },
  { left: "60%", delay: "0.12s", color: "#e7c26a" },
  { left: "74%", delay: "0.28s", color: "#4caf50" },
  { left: "88%", delay: "0.14s", color: "#ff6b6b" },
  { left: "26%", delay: "0.36s", color: "#f3d786" },
  { left: "68%", delay: "0.42s", color: "#ffffff" },
] as const;

const containerStyle: CSSProperties = {
  position: "relative",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  height: "100%",
  padding: 24,
  textAlign: "center",
  gap: 16,
  background: "radial-gradient(ellipse at 50% 28%, #1a3d2b 0%, #0e2018 55%, #080d12 100%)",
  animation: "fadeIn 0.4s ease-out",
};

const cardPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 14,
  padding: "28px 24px",
  borderRadius: 22,
  background: "linear-gradient(160deg, rgba(24, 32, 42, 0.94), rgba(14, 19, 27, 0.96))",
  border: "1px solid rgba(231, 194, 106, 0.38)",
  boxShadow: "0 18px 46px rgba(0, 0, 0, 0.55)",
  width: "100%",
  maxWidth: 340,
  animation: "springPop 0.38s cubic-bezier(0.22, 1, 0.36, 1)",
};

const trophyStyle: CSSProperties = {
  fontSize: 48,
  lineHeight: 1,
};

const titleStyle: CSSProperties = {
  fontSize: 13,
  fontWeight: 800,
  letterSpacing: 2.5,
  textTransform: "uppercase",
  color: "var(--color-gold)",
};

const resultStyle: CSSProperties = {
  fontSize: 28,
  fontWeight: 800,
};

const labelStyle: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: "var(--color-text-muted)",
  textTransform: "uppercase",
  letterSpacing: 1.2,
  marginTop: 4,
};

const scoreContainerStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  width: "100%",
};

const scoreRowStyle: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  padding: "9px 14px",
  borderRadius: "var(--radius-md)",
  backgroundColor: "rgba(255, 255, 255, 0.06)",
};

const scoreNameStyle: CSSProperties = {
  fontWeight: 600,
};

const scoreValueStyle: CSSProperties = {
  fontWeight: 800,
  color: "var(--color-gold)",
};

const waitingStyle: CSSProperties = {
  fontSize: 13,
  color: "var(--color-text-muted)",
  animation: "pulse 1.5s ease-in-out infinite",
  marginTop: 6,
};

export function ResultScreen({ playerView }: ResultScreenProps): React.JSX.Element {
  const { status, players, scores, myPlayerId } = playerView;
  const winnerId = status.kind === "finished" ? status.winnerId : null;
  const isWinner = winnerId === myPlayerId;
  const winnerName = winnerId ? (players.find((p) => p.id === winnerId)?.name ?? "Unknown") : null;

  const resultColor = isWinner
    ? "var(--color-gold)"
    : winnerId
      ? "#ff8a8a"
      : "var(--color-text-muted)";

  const resultText = isWinner ? "You Win!" : winnerName ? `${winnerName} Wins` : "Draw";

  const hasScores = Object.keys(scores).length > 0;

  return (
    <div style={containerStyle}>
      {isWinner &&
        CONFETTI.map((piece) => (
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

      <div style={cardPanelStyle}>
        <span style={trophyStyle}>{isWinner ? "🏆" : winnerId ? "🎴" : "🤝"}</span>
        <p style={titleStyle}>Game Over</p>
        <p style={{ ...resultStyle, color: resultColor }}>{resultText}</p>

        {hasScores && (
          <>
            <p style={labelStyle}>Final Standings</p>
            <div style={scoreContainerStyle}>
              {players.map((player) => (
                <div
                  key={player.id}
                  style={{
                    ...scoreRowStyle,
                    border:
                      player.id === myPlayerId
                        ? "1px solid rgba(231, 194, 106, 0.55)"
                        : "1px solid transparent",
                  }}
                >
                  <span style={scoreNameStyle}>
                    {player.id === winnerId ? "👑 " : ""}
                    {player.name}
                    {player.id === myPlayerId ? " (you)" : ""}
                  </span>
                  <span style={scoreValueStyle}>{scores[player.id] ?? 0}</span>
                </div>
              ))}
            </div>
          </>
        )}

        <p style={waitingStyle}>Next round starting soon...</p>
      </div>
    </div>
  );
}
