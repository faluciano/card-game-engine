// ─── Opponent Info ─────────────────────────────────────────────────
// Compact tabletop seat pills showing opponents, their card/deck counts,
// and Go Fish book counts. Opponents whose hand is face-up (Blackjack)
// already have a row on the table, so they are left out here. The
// player whose turn it is gets a gold outline.

import type React from "react";
import type { CSSProperties } from "react";
import type { PlayerView } from "@card-engine/shared";

interface OpponentInfoProps {
  readonly playerView: PlayerView;
}

const rowStyle: CSSProperties = {
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  gap: 8,
  flexWrap: "wrap",
  justifyContent: "center",
};

const pillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "4px 10px 4px 6px",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "rgba(10, 16, 22, 0.65)",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  fontSize: 12,
  animation: "fadeIn 0.3s ease-out",
};

const avatarStyle: CSSProperties = {
  width: 20,
  height: 20,
  borderRadius: "50%",
  backgroundColor: "rgba(255, 255, 255, 0.12)",
  color: "var(--color-text)",
  fontSize: 10,
  fontWeight: 800,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

const nameStyle: CSSProperties = {
  color: "var(--color-text)",
  fontWeight: 600,
  maxWidth: 84,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const countBadgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 20,
  height: 20,
  padding: "0 5px",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "rgba(255, 255, 255, 0.1)",
  color: "var(--color-text)",
  fontSize: 11,
  fontWeight: 700,
  lineHeight: 1,
};

const booksBadgeStyle: CSSProperties = {
  ...countBadgeStyle,
  backgroundColor: "rgba(231, 194, 106, 0.2)",
  color: "var(--color-gold)",
};

const activePillStyle: CSSProperties = {
  ...pillStyle,
  border: "1px solid rgba(231, 194, 106, 0.7)",
  boxShadow: "0 0 10px rgba(231, 194, 106, 0.25)",
};

export function OpponentInfo({ playerView }: OpponentInfoProps): React.JSX.Element | null {
  const { myPlayerId, players, zones } = playerView;

  const opponents = players
    .map((player, index) => ({ player, index }))
    .filter(({ player }) => player.id !== myPlayerId)
    .filter(({ index }) => !zones[`hand:${index}`]?.cards.some((card) => card !== null));

  if (opponents.length === 0) return null;

  return (
    <div style={rowStyle}>
      {opponents.map(({ player, index }) => {
        const handZone = zones[`hand:${index}`] ?? zones[`deck:${index}`];
        const cardCount = handZone?.cardCount ?? 0;
        const booksZone = zones[`books:${index}`];
        const bookCount = booksZone ? Math.floor(booksZone.cardCount / 4) : 0;
        const initial = player.name.trim().charAt(0).toUpperCase() || "?";

        return (
          <div
            key={player.id}
            style={player.id === playerView.activePlayerId ? activePillStyle : pillStyle}
          >
            <span style={avatarStyle}>{initial}</span>
            <span style={nameStyle}>{player.name}</span>
            <span style={countBadgeStyle} title="Cards">
              {cardCount}
            </span>
            {bookCount > 0 && (
              <span style={booksBadgeStyle} title="Books">
                ★{bookCount}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
