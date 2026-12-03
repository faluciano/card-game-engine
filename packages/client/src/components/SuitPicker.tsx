// ─── Suit Picker ───────────────────────────────────────────────────
// Tactile high-contrast suit medallions shown during Crazy Eights'
// choose_suit phase. Uses luminous ruby for red suits and bright silver-ivory
// for dark suits so all four suits read clearly on dark tabletop surfaces.

import type React from "react";
import { useCallback } from "react";
import type { CSSProperties } from "react";
import type { HostAction, PlayerId, ValidAction } from "@card-engine/shared";
import { formatSuitName, isRedSuit, suitSymbol } from "@card-engine/host-core/catalog";

interface SuitPickerProps {
  readonly validActions: readonly ValidAction[];
  readonly playerId: PlayerId;
  readonly sendAction: (action: HostAction) => void;
  /** A move is in flight: every suit is disabled until the table answers. */
  readonly locked?: boolean;
}

interface SuitDisplay {
  readonly symbol: string;
  readonly label: string;
  readonly red: boolean;
}

const SUITS: readonly string[] = ["hearts", "diamonds", "clubs", "spades"];

const SUIT_ACTIONS: Readonly<Record<string, SuitDisplay>> = Object.fromEntries(
  SUITS.map((suit) => [
    `choose_${suit}`,
    { symbol: suitSymbol(suit), label: formatSuitName(suit), red: isRedSuit(suit) },
  ]),
);

const SUIT_ORDER: readonly string[] = SUITS.map((suit) => `choose_${suit}`);

const wrapperStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 8,
  animation: "springPop 0.25s ease-out",
};

const promptStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 1,
  textTransform: "uppercase",
  color: "var(--color-gold)",
};

const rowStyle: CSSProperties = {
  display: "flex",
  gap: 14,
  justifyContent: "center",
  padding: "4px 0",
};

const buttonBase: CSSProperties = {
  width: 64,
  height: 64,
  borderRadius: "50%",
  cursor: "pointer",
  transition: "transform 0.12s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.15s ease-out",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 32,
  lineHeight: 1,
  padding: 0,
};

const redButtonStyle: CSSProperties = {
  ...buttonBase,
  background:
    "radial-gradient(circle at 35% 30%, rgba(255, 107, 107, 0.28), rgba(214, 48, 49, 0.14))",
  border: "2px solid var(--color-card-red-bright)",
  color: "var(--color-card-red-bright)",
  boxShadow: "0 4px 14px rgba(214, 48, 49, 0.28)",
};

const darkSuitButtonStyle: CSSProperties = {
  ...buttonBase,
  background:
    "radial-gradient(circle at 35% 30%, rgba(238, 242, 248, 0.22), rgba(28, 35, 48, 0.72))",
  border: "2px solid rgba(238, 242, 248, 0.78)",
  color: "var(--color-suit-dark-on-dark)",
  boxShadow: "0 4px 14px rgba(0, 0, 0, 0.42)",
};

const cellStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 5,
};

const labelStyle: CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  color: "var(--color-text)",
  lineHeight: 1,
};

function handlePointerDown(e: React.PointerEvent<HTMLButtonElement>): void {
  e.currentTarget.style.transform = "scale(0.92)";
}

function handlePointerUp(e: React.PointerEvent<HTMLButtonElement>): void {
  e.currentTarget.style.transform = "scale(1)";
}

export function SuitPicker({
  validActions,
  playerId,
  sendAction,
  locked = false,
}: SuitPickerProps): React.JSX.Element {
  const handleChoose = useCallback(
    (actionName: string) => {
      navigator.vibrate?.(16);
      sendAction({
        type: "GAME_ACTION",
        action: { kind: "declare", playerId, declaration: actionName },
      });
    },
    [sendAction, playerId],
  );

  const actionMap = new Map(validActions.map((a) => [a.actionName, a]));

  return (
    <div style={wrapperStyle}>
      <span style={promptStyle}>Choose the Active Suit</span>
      <div style={rowStyle}>
        {SUIT_ORDER.map((actionName) => {
          const suit = SUIT_ACTIONS[actionName];
          if (!suit) return null;

          const action = actionMap.get(actionName);
          const isDisabled = locked || !action?.enabled;
          const style = suit.red ? redButtonStyle : darkSuitButtonStyle;

          return (
            <div key={actionName} style={cellStyle}>
              <button
                type="button"
                style={isDisabled ? { ...style, opacity: 0.38, cursor: "not-allowed" } : style}
                disabled={isDisabled}
                onClick={() => handleChoose(actionName)}
                onPointerDown={isDisabled ? undefined : handlePointerDown}
                onPointerUp={isDisabled ? undefined : handlePointerUp}
                onPointerLeave={isDisabled ? undefined : handlePointerUp}
                aria-label={suit.label}
              >
                {suit.symbol}
              </button>
              <span style={labelStyle}>{suit.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
