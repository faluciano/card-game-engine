// ─── Action Bar ────────────────────────────────────────────────────
// Renders tactile tabletop action controls based on valid engine moves.
// Gives context-aware prompts ("Ask for 7s from:", "Swipe up or tap Play"),
// haptic press feedback, and clear disabled-move explanations.

import type React from "react";
import { useCallback } from "react";
import type { CSSProperties } from "react";
import type { HostAction, PlayerId, PlayerView, ValidAction } from "@card-engine/shared";
import {
  buildGameAction,
  disabledActionHints,
  isSuitPickerPhase,
  needsCardSelectionHint,
  otherPlayerTargets,
  targetsOtherPlayer,
  type SelectedCard,
} from "../lib/action-bar.js";
import { SuitPicker } from "./SuitPicker.js";

interface ActionBarProps {
  readonly playerView: PlayerView;
  readonly validActions: readonly ValidAction[];
  readonly playerId: PlayerId;
  readonly sendAction: (action: HostAction) => void;
  /** The currently selected card, needed for play_card actions. */
  readonly selectedCard?: SelectedCard | null;
  /** A move is in flight: every button is disabled until the table answers. */
  readonly locked?: boolean;
}

const containerStyle: CSSProperties = {
  flexShrink: 0,
  padding: "6px 0 4px",
};

const buttonsStyle: CSSProperties = {
  display: "flex",
  gap: 10,
  flexWrap: "wrap",
  justifyContent: "center",
};

// Buttons share a row in equal widths, so Hit / Stand / Double Down stay on
// one line on a phone even when one of them is disabled.
const buttonBaseStyle: CSSProperties = {
  minHeight: 52,
  minWidth: 88,
  padding: "12px 10px",
  borderRadius: "var(--radius-pill)",
  border: "none",
  fontSize: 15,
  fontWeight: 800,
  letterSpacing: 0.4,
  cursor: "pointer",
  transition: "transform 0.12s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.15s ease-out",
  flex: "1 1 0",
  maxWidth: 210,
  touchAction: "manipulation",
};

const waitingPillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  padding: "10px 18px",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "rgba(10, 16, 22, 0.55)",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  fontSize: 13,
  fontWeight: 600,
  color: "var(--color-text-muted)",
  animation: "pulse 1.6s ease-in-out infinite",
};

const waitingWrapStyle: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  padding: "8px 0",
};

const disabledButtonStyle: CSSProperties = {
  ...buttonBaseStyle,
  backgroundColor: "rgba(255, 255, 255, 0.08)",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  color: "var(--color-text-muted)",
  cursor: "not-allowed",
  opacity: 0.55,
};

const primaryButtonStyle: CSSProperties = {
  ...buttonBaseStyle,
  background: "linear-gradient(135deg, #f3d786 0%, #d4a644 100%)",
  color: "#15120a",
  boxShadow: "0 4px 16px rgba(231, 194, 106, 0.34), inset 0 1px 0 rgba(255,255,255,0.45)",
};

const secondaryButtonStyle: CSSProperties = {
  ...buttonBaseStyle,
  background: "linear-gradient(135deg, #8c63ff 0%, #6838e8 100%)",
  color: "#fff",
  boxShadow: "0 4px 14px rgba(124, 77, 255, 0.32), inset 0 1px 0 rgba(255,255,255,0.22)",
};

const targetGroupStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  width: "100%",
};

const targetCaptionStyle: CSSProperties = {
  textAlign: "center",
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 0.6,
  textTransform: "uppercase",
  color: "var(--color-gold)",
  margin: 0,
};

const hintStyle: CSSProperties = {
  textAlign: "center",
  fontSize: 12,
  color: "rgba(230, 233, 238, 0.72)",
  padding: "6px 0 0",
};

const disabledHintStyle: CSSProperties = {
  ...hintStyle,
  color: "var(--color-gold)",
};

function handlePointerDown(e: React.PointerEvent<HTMLButtonElement>): void {
  e.currentTarget.style.transform = "scale(0.94)";
}

function handlePointerUp(e: React.PointerEvent<HTMLButtonElement>): void {
  e.currentTarget.style.transform = "scale(1)";
}

export function ActionBar({
  playerView,
  validActions,
  playerId,
  sendAction,
  selectedCard = null,
  locked = false,
}: ActionBarProps): React.JSX.Element {
  const { isMyTurn } = playerView;

  const handleAction = useCallback(
    (validAction: ValidAction, targetPlayerIndex: number | null = null) => {
      const action = buildGameAction(validAction, playerId, selectedCard, targetPlayerIndex);
      if (action !== null) {
        navigator.vibrate?.(14);
        sendAction(action);
      }
    },
    [sendAction, playerId, selectedCard],
  );

  if (!isMyTurn) {
    return (
      <div style={containerStyle}>
        <div style={waitingWrapStyle}>
          <span style={waitingPillStyle}>Waiting for other player...</span>
        </div>
      </div>
    );
  }

  if (validActions.length === 0) {
    return (
      <div style={containerStyle}>
        <div style={waitingWrapStyle}>
          <span style={waitingPillStyle}>No actions available</span>
        </div>
      </div>
    );
  }

  if (isSuitPickerPhase(validActions)) {
    return (
      <div style={containerStyle}>
        <SuitPicker
          validActions={validActions}
          playerId={playerId}
          sendAction={sendAction}
          locked={locked}
        />
      </div>
    );
  }

  const needsCardHint = needsCardSelectionHint(validActions, selectedCard);
  const hasPlayCard = validActions.some((a) => a.actionName === "play_card" && a.enabled);
  const targets = otherPlayerTargets(playerView.players, playerId);

  return (
    <div style={containerStyle}>
      <div style={buttonsStyle}>
        {validActions.map((action, idx) => {
          if (targetsOtherPlayer(action)) {
            const caption = selectedCard ? `Ask for ${selectedCard.rank}s from:` : action.label;
            return (
              <div key={action.actionName} style={targetGroupStyle}>
                <p style={targetCaptionStyle}>{caption}</p>
                <div style={buttonsStyle}>
                  {targets.map(({ index, player }) => (
                    <ActionButton
                      key={player.id}
                      label={player.name}
                      primary
                      disabled={
                        locked ||
                        !action.enabled ||
                        buildGameAction(action, playerId, selectedCard, index) === null
                      }
                      onPress={() => handleAction(action, index)}
                    />
                  ))}
                </div>
              </div>
            );
          }

          const isPlayCard = action.actionName === "play_card";
          const needsSelection = isPlayCard && !selectedCard;
          const label = needsSelection
            ? "Select or swipe a card"
            : isPlayCard && selectedCard
              ? `Play ${selectedCard.rank}`
              : action.label;

          return (
            <ActionButton
              key={action.actionName}
              label={label}
              primary={isPlayCard || idx === 0}
              disabled={
                locked ||
                !action.enabled ||
                buildGameAction(action, playerId, selectedCard) === null
              }
              onPress={() => handleAction(action)}
            />
          );
        })}
      </div>
      {needsCardHint && (
        <p style={hintStyle}>
          {hasPlayCard
            ? "Swipe a green card up to play, or tap to select"
            : "Tap a card in your hand to pick a rank"}
        </p>
      )}
      {disabledActionHints(validActions, locked).map((hint) => (
        <p key={hint} style={disabledHintStyle}>
          {hint}
        </p>
      ))}
    </div>
  );
}

interface ActionButtonProps {
  readonly label: string;
  readonly primary: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

function ActionButton({ label, primary, disabled, onPress }: ActionButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      style={disabled ? disabledButtonStyle : primary ? primaryButtonStyle : secondaryButtonStyle}
      disabled={disabled}
      onClick={onPress}
      onPointerDown={disabled ? undefined : handlePointerDown}
      onPointerUp={disabled ? undefined : handlePointerUp}
      onPointerLeave={disabled ? undefined : handlePointerUp}
    >
      {label}
    </button>
  );
}
