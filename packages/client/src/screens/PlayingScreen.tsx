// ─── Playing Screen ────────────────────────────────────────────────
// Main tactile gameplay screen composing GameInfo, OpponentInfo,
// CompactZones (3D stacked piles), HandViewer (3D arched fan + drag to
// play), and ActionBar over a tabletop felt surface matching the table.

import type React from "react";
import { useState } from "react";
import type { CSSProperties } from "react";
import type { PlayerView, RulesetSummary, ValidAction } from "@card-engine/shared";
import { usePlayingScreenModel } from "../hooks/usePlayingScreenModel.js";
import type { SendActionWithResult } from "../hooks/useGameActionSender.js";
import { GameInfo } from "../components/GameInfo.js";
import { HandViewer } from "../components/HandViewer.js";
import { ActionBar } from "../components/ActionBar.js";
import { RoundResultsBanner } from "../components/RoundResultsBanner.js";
import { OpponentInfo } from "../components/OpponentInfo.js";
import { CompactZones } from "../components/CompactZones.js";
import { DiscardPileModal } from "../components/DiscardPileModal.js";
import { Toast } from "../components/Toast.js";
import { HowToPlaySheet } from "../components/HowToPlaySheet.js";

interface PlayingScreenProps {
  readonly playerView: PlayerView;
  readonly validActions: readonly ValidAction[];
  readonly sendActionWithResult: SendActionWithResult;
  readonly playableCardIds: ReadonlySet<string>;
  /** The game being played; its instructions back the "How to play" button. */
  readonly ruleset?: RulesetSummary | null;
}

const baseContainerStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  padding: "12px 14px 14px",
  gap: 8,
  animation: "fadeIn 0.3s ease-out",
  position: "relative",
  overflow: "hidden",
};

export function PlayingScreen({
  playerView,
  validActions,
  sendActionWithResult,
  playableCardIds,
  ruleset = null,
}: PlayingScreenProps): React.JSX.Element {
  const model = usePlayingScreenModel({ playerView, validActions, sendActionWithResult });
  const [discardModalOpen, setDiscardModalOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const instructions = ruleset?.instructions ?? [];

  const { tableTheme } = model;
  const feltStyle: CSSProperties = {
    ...baseContainerStyle,
    background: `radial-gradient(ellipse 110% 75% at 50% 32%, ${tableTheme.surfaceCenter} 0%, ${tableTheme.surfaceMid} 56%, ${tableTheme.surfaceEdge} 100%)`,
    boxShadow: playerView.isMyTurn
      ? `inset 0 0 42px ${tableTheme.accentGlow}`
      : "inset 0 0 36px rgba(0, 0, 0, 0.45)",
    transition: "box-shadow 0.35s ease-out",
  };

  return (
    <div style={feltStyle}>
      <GameInfo
        playerView={playerView}
        validActions={validActions}
        turnPulse={model.turnPulse}
        onShowRules={instructions.length > 0 ? () => setRulesOpen(true) : undefined}
      />
      <OpponentInfo playerView={playerView} />

      {model.hasCompactZones && (
        <CompactZones
          discardZone={model.discardZone}
          discardCards={model.discardCards}
          deckZone={model.deckZone}
          deckZoneName={model.deckZoneName}
          onOpenDiscard={() => setDiscardModalOpen(true)}
          onDrawFromDeck={model.handleDrawFromDeck}
        />
      )}

      <HandViewer
        playerView={model.handPlayerView}
        onCardSelect={model.showCardSelection ? model.handleCardSelect : undefined}
        onQuickPlay={model.handleQuickPlay}
        onTapPersonalDeck={model.handleTapPersonalDeck}
        selectedCardId={model.selectedCard?.cardId}
        playableCardIds={model.highlightPlayable ? playableCardIds : undefined}
      />
      <ActionBar
        playerView={playerView}
        validActions={validActions}
        playerId={playerView.myPlayerId}
        sendAction={model.handleSendAction}
        selectedCard={model.selectedCard}
        locked={model.isActionLocked}
      />
      {model.isRoundEnd && (
        <RoundResultsBanner
          result={model.myResult}
          playerScore={model.myScore}
          opponentScores={model.npcScores}
          onNewRound={model.handleNewRound}
          disabled={model.isActionLocked}
        />
      )}
      <Toast message={model.actionFailure?.message} triggerKey={model.actionFailure?.key ?? 0} />

      {discardModalOpen && (
        <DiscardPileModal cards={model.discardCards} onClose={() => setDiscardModalOpen(false)} />
      )}

      {rulesOpen && ruleset && (
        <HowToPlaySheet
          gameName={ruleset.name}
          description={ruleset.description}
          instructions={instructions}
          onClose={() => setRulesOpen(false)}
        />
      )}
    </div>
  );
}
