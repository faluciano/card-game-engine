// ─── Game Info ─────────────────────────────────────────────────────
// Compact tabletop status bar: whose turn it is in plain words (and on
// your turn, what you can do), the score once anyone has one, the
// active suit, a button for the game's rules, and live game HUD badges
// (Hearts broken, War pot, Go Fish books/catch).

import type React from "react";
import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { PlayerView, ValidAction } from "@card-engine/shared";
import { getGameHudBadges, type HudBadge } from "@card-engine/host-core/catalog";
import { describeGameStatus, hasAnyScore } from "../lib/game-status.js";
import { ActiveSuitBadge } from "./ActiveSuitBadge.js";

interface GameInfoProps {
  readonly playerView: PlayerView;
  readonly validActions: readonly ValidAction[];
  /** When true, plays a more noticeable pulse when your turn starts. */
  readonly turnPulse?: boolean;
  /** Opens the how-to-play sheet; the button is hidden without it. */
  readonly onShowRules?: () => void;
}

const wrapperStyle: CSSProperties = {
  flexShrink: 0,
  display: "flex",
  flexDirection: "column",
  gap: 6,
};

const barStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  // The right side leaves room for the fixed connection dot.
  padding: "8px 30px 8px 12px",
  borderRadius: "var(--radius-lg)",
  backgroundColor: "rgba(10, 16, 22, 0.72)",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  backdropFilter: "blur(8px)",
  fontSize: 13,
};

const barMyTurnStyle: CSSProperties = {
  ...barStyle,
  border: "1px solid rgba(231, 194, 106, 0.55)",
  boxShadow: "0 0 16px rgba(231, 194, 106, 0.16)",
};

const cellStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 1,
  flexShrink: 0,
  minWidth: 0,
};

const labelStyle: CSSProperties = {
  fontSize: 9,
  fontWeight: 700,
  color: "var(--color-text-muted)",
  textTransform: "uppercase",
  letterSpacing: 0.8,
};

const valueStyle: CSSProperties = {
  fontSize: 13,
  fontWeight: 700,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  maxWidth: "100%",
};

const statusBlockStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  gap: 1,
};

const statusTitleStyle: CSSProperties = {
  fontSize: 15,
  fontWeight: 800,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

const statusTitleMineStyle: CSSProperties = {
  ...statusTitleStyle,
  color: "var(--color-gold)",
};

const statusTitleMinePulseStyle: CSSProperties = {
  ...statusTitleMineStyle,
  animation: "turnPulseText 1s ease-out",
};

const statusDetailStyle: CSSProperties = {
  fontSize: 12,
  color: "var(--color-text-muted)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

const rulesButtonStyle: CSSProperties = {
  flexShrink: 0,
  width: 34,
  height: 34,
  borderRadius: "50%",
  border: "1px solid rgba(255, 255, 255, 0.18)",
  backgroundColor: "rgba(255, 255, 255, 0.08)",
  color: "var(--color-text)",
  fontSize: 16,
  fontWeight: 800,
  fontFamily: "inherit",
  cursor: "pointer",
  touchAction: "manipulation",
};

const badgesRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexWrap: "wrap",
  gap: 6,
};

function badgeColors(badge: HudBadge): CSSProperties {
  const base: CSSProperties = {
    padding: "3px 10px",
    borderRadius: "var(--radius-pill)",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 0.3,
    whiteSpace: "nowrap",
    animation: badge.pulse ? "pulse 1.4s ease-in-out infinite" : "fadeIn 0.25s ease-out",
  };
  switch (badge.tone) {
    case "gold":
      return {
        ...base,
        backgroundColor: "rgba(231, 194, 106, 0.18)",
        border: "1px solid rgba(231, 194, 106, 0.55)",
        color: "var(--color-gold)",
      };
    case "danger":
      return {
        ...base,
        backgroundColor: "rgba(220, 53, 69, 0.2)",
        border: "1px solid rgba(255, 107, 107, 0.5)",
        color: "#ff8a8a",
      };
    case "success":
      return {
        ...base,
        backgroundColor: "rgba(40, 167, 69, 0.2)",
        border: "1px solid rgba(72, 213, 121, 0.5)",
        color: "#7bf0a3",
      };
    case "info":
      return {
        ...base,
        backgroundColor: "rgba(124, 77, 255, 0.18)",
        border: "1px solid rgba(164, 130, 255, 0.45)",
        color: "#d4c4ff",
      };
    default:
      return {
        ...base,
        backgroundColor: "rgba(255, 255, 255, 0.08)",
        border: "1px solid rgba(255, 255, 255, 0.14)",
        color: "var(--color-text-muted)",
      };
  }
}

export function GameInfo({
  playerView,
  validActions,
  turnPulse = false,
  onShowRules,
}: GameInfoProps): React.JSX.Element {
  const { scores, isMyTurn, myPlayerId, stringVariables, variables, zones, players } = playerView;

  const myScore = scores[myPlayerId] ?? 0;
  const status = describeGameStatus(playerView, validActions);
  const titleStyle =
    status.tone !== "mine"
      ? statusTitleStyle
      : turnPulse
        ? statusTitleMinePulseStyle
        : statusTitleMineStyle;
  const activeSuit = stringVariables?.active_suit ?? "";

  const hudBadges = useMemo(() => {
    const zoneCounts: Record<string, number> = {};
    for (const [name, zone] of Object.entries(zones)) {
      zoneCounts[name] = zone.cardCount;
    }
    return getGameHudBadges({
      variables: variables ?? {},
      stringVariables: stringVariables ?? {},
      zoneCounts,
      players,
    });
  }, [variables, stringVariables, zones, players]);

  return (
    <div style={wrapperStyle}>
      <div style={isMyTurn ? barMyTurnStyle : barStyle}>
        <div style={statusBlockStyle} role="status" aria-live="polite">
          <span style={titleStyle}>{status.title}</span>
          {status.detail && <span style={statusDetailStyle}>{status.detail}</span>}
        </div>
        {/* Games like Blackjack only score at the end of a round. */}
        {hasAnyScore(playerView) && (
          <div style={cellStyle}>
            <span style={labelStyle}>Score</span>
            <span style={{ ...valueStyle, color: "var(--color-gold)" }}>{myScore}</span>
          </div>
        )}
        <ActiveSuitBadge activeSuit={activeSuit} />
        {onShowRules && (
          <button
            type="button"
            style={rulesButtonStyle}
            onClick={onShowRules}
            aria-label="How to play"
          >
            ?
          </button>
        )}
      </div>

      {hudBadges.length > 0 && (
        <div style={badgesRowStyle}>
          {hudBadges.map((badge) => (
            <span key={badge.id} style={badgeColors(badge)}>
              {badge.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
