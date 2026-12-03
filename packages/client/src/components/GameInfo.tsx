// ─── Game Info ─────────────────────────────────────────────────────
// Compact tabletop status bar showing phase, turn/score, live game HUD
// badges (Hearts broken, War pot, Go Fish books/catch), and a luminous
// "Your Turn" spotlight pill.

import type React from "react";
import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { PlayerView } from "@card-engine/shared";
import { formatPhaseName, getGameHudBadges, type HudBadge } from "@card-engine/host-core/catalog";
import { ActiveSuitBadge } from "./ActiveSuitBadge.js";

interface GameInfoProps {
  readonly playerView: PlayerView;
  /** When true, plays a more noticeable pulse animation on the turn badge. */
  readonly turnPulse?: boolean;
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
  padding: "8px 12px",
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
  flex: 1,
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

const turnIndicatorStyle: CSSProperties = {
  padding: "5px 11px",
  borderRadius: "var(--radius-pill)",
  background: "linear-gradient(135deg, #f3d786 0%, #d4a644 100%)",
  color: "#15120a",
  fontSize: 11,
  fontWeight: 800,
  textTransform: "uppercase",
  letterSpacing: 0.7,
  whiteSpace: "nowrap",
  boxShadow: "0 2px 10px rgba(231, 194, 106, 0.35)",
};

const turnIndicatorPulseStyle: CSSProperties = {
  ...turnIndicatorStyle,
  animation: "turnPulseNotify 1s ease-out",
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

export function GameInfo({ playerView, turnPulse = false }: GameInfoProps): React.JSX.Element {
  const {
    currentPhase,
    turnNumber,
    scores,
    isMyTurn,
    myPlayerId,
    stringVariables,
    variables,
    zones,
    players,
  } = playerView;

  const myScore = scores[myPlayerId] ?? 0;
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
        <div style={cellStyle}>
          <span style={labelStyle}>Phase</span>
          <span style={valueStyle}>{formatPhaseName(currentPhase)}</span>
        </div>
        <div style={cellStyle}>
          <span style={labelStyle}>Turn</span>
          <span style={valueStyle}>{turnNumber}</span>
        </div>
        <div style={cellStyle}>
          <span style={labelStyle}>Score</span>
          <span style={{ ...valueStyle, color: "var(--color-gold)" }}>{myScore}</span>
        </div>
        {isMyTurn && (
          <div style={turnPulse ? turnIndicatorPulseStyle : turnIndicatorStyle}>Your Turn</div>
        )}
        <ActiveSuitBadge activeSuit={activeSuit} />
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
