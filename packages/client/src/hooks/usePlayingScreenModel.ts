// ─── usePlayingScreenModel ─────────────────────────────────────────
// All non-JSX state for the gameplay screen: card selection (reset when
// the valid-action set changes), the turn pulse + haptic, the compact
// pile split, round-end data and the "new round" declaration. Moves go
// through `useGameActionSender`, so a double tap cannot send one twice.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  Card,
  CardInstanceId,
  HostAction,
  PlayerView,
  ValidAction,
} from "@card-engine/shared";
import {
  getNpcScoreRows,
  resolveTableTheme,
  type NpcScoreRow,
  type TableTheme,
} from "@card-engine/host-core/catalog";
import {
  buildGameAction,
  hasCardSelectionAction,
  hasPlayCardAction,
  type SelectedCard,
} from "../lib/action-bar.js";
import {
  actionFingerprint,
  pickNewRoundAction,
  splitCompactZones,
  visibleCards,
  type CompactZoneSplit,
} from "../lib/playing-screen.js";
import {
  useGameActionSender,
  type ActionFailureNotice,
  type SendActionWithResult,
} from "./useGameActionSender.js";

/** How long the "your turn" pulse animation runs. */
const TURN_PULSE_MS = 2000;
/** Haptic double-pulse on turn start. */
const TURN_VIBRATION_PATTERN: readonly number[] = [100, 50, 100];

export interface PlayingScreenModelInput {
  readonly playerView: PlayerView;
  readonly validActions: readonly ValidAction[];
  readonly sendActionWithResult: SendActionWithResult;
}

export interface PlayingScreenModel extends CompactZoneSplit {
  readonly tableTheme: TableTheme;
  readonly selectedCard: SelectedCard | null;
  readonly showCardSelection: boolean;
  /** Whether to dim cards the play_card condition rejects. */
  readonly highlightPlayable: boolean;
  readonly handleCardSelect: (cardId: CardInstanceId, zoneName: string) => void;
  /** Sends play_card immediately (drag/flick up or double-tap); undefined when play_card is unavailable. */
  readonly handleQuickPlay?: (cardId: CardInstanceId, zoneName: string) => void;
  /** Draws directly when tapping the draw pile; undefined when draw is unavailable. */
  readonly handleDrawFromDeck?: () => void;
  /** Flips directly when tapping a personal deck stack (e.g. War); undefined when flip is unavailable. */
  readonly handleTapPersonalDeck?: () => void;
  readonly handleSendAction: (action: HostAction) => void;
  /** A move is in flight: disable the move buttons. */
  readonly isActionLocked: boolean;
  /** The last move the table did not take, for the toast. */
  readonly actionFailure: ActionFailureNotice | null;
  readonly turnPulse: boolean;
  /** PlayerView with the compact piles removed, for HandViewer. */
  readonly handPlayerView: PlayerView;
  /** Visible discard cards; index 0 is the most recently played. */
  readonly discardCards: readonly Card[];
  readonly hasCompactZones: boolean;
  readonly isRoundEnd: boolean;
  readonly myResult: number;
  readonly myScore: number;
  readonly npcScores: readonly NpcScoreRow[];
  /** Sends the round-end declaration, if the ruleset offers one. */
  readonly handleNewRound: () => void;
}

export function usePlayingScreenModel({
  playerView,
  validActions,
  sendActionWithResult,
}: PlayingScreenModelInput): PlayingScreenModel {
  const [selectedCard, setSelectedCard] = useState<SelectedCard | null>(null);
  const {
    send,
    isLocked: isActionLocked,
    failure: actionFailure,
  } = useGameActionSender(sendActionWithResult, playerView);

  // ─── Turn notification: detect false → true transition ──────────
  const prevIsMyTurnRef = useRef<boolean>(playerView.isMyTurn);
  const [turnPulse, setTurnPulse] = useState(false);

  useEffect(() => {
    const wasMyTurn = prevIsMyTurnRef.current;
    prevIsMyTurnRef.current = playerView.isMyTurn;
    if (wasMyTurn || !playerView.isMyTurn) return;

    navigator.vibrate?.([...TURN_VIBRATION_PATTERN]);
    setTurnPulse(true);
    const timer = setTimeout(() => setTurnPulse(false), TURN_PULSE_MS);
    return () => clearTimeout(timer);
  }, [playerView.isMyTurn]);

  // ─── Selection resets whenever the set of valid actions changes ──
  const fingerprint = actionFingerprint(validActions);
  // biome-ignore lint/correctness/useExhaustiveDependencies: fingerprint is the deliberate trigger — selection resets when the action set changes
  useEffect(() => {
    setSelectedCard(null);
  }, [fingerprint]);

  const handleCardSelect = useCallback(
    (cardId: CardInstanceId, zoneName: string) => {
      const card = playerView.zones[zoneName]?.cards.find((c) => c?.id === cardId);
      if (!card) return;
      setSelectedCard((prev) =>
        prev?.cardId === cardId ? null : { cardId, zoneName, rank: card.rank },
      );
    },
    [playerView.zones],
  );

  const handleSendAction = useCallback(
    (action: HostAction) => {
      if (isActionLocked) return;
      send(action);
      setSelectedCard(null);
    },
    [isActionLocked, send],
  );

  // ─── Tactile direct gestures (drag-to-play, tap-deck-to-draw, tap-deck-to-flip) ──
  const playCardValidAction = useMemo(
    () =>
      playerView.isMyTurn
        ? (validActions.find((a) => a.actionName === "play_card" && a.enabled) ?? null)
        : null,
    [playerView.isMyTurn, validActions],
  );

  const drawValidAction = useMemo(
    () =>
      playerView.isMyTurn
        ? (validActions.find((a) => a.actionName === "draw" && a.enabled) ?? null)
        : null,
    [playerView.isMyTurn, validActions],
  );

  const flipValidAction = useMemo(
    () =>
      playerView.isMyTurn
        ? (validActions.find((a) => a.actionName === "flip" && a.enabled) ?? null)
        : null,
    [playerView.isMyTurn, validActions],
  );

  const handleQuickPlay = useMemo(() => {
    if (!playCardValidAction || isActionLocked) return undefined;
    return (cardId: CardInstanceId, zoneName: string) => {
      const card = playerView.zones[zoneName]?.cards.find((c) => c?.id === cardId);
      if (!card) return;
      const action = buildGameAction(playCardValidAction, playerView.myPlayerId, {
        cardId,
        zoneName,
        rank: card.rank,
      });
      if (action !== null) handleSendAction(action);
    };
  }, [
    playCardValidAction,
    isActionLocked,
    playerView.zones,
    playerView.myPlayerId,
    handleSendAction,
  ]);

  const handleDrawFromDeck = useMemo(() => {
    if (!drawValidAction || isActionLocked) return undefined;
    return () => {
      const action = buildGameAction(drawValidAction, playerView.myPlayerId, null);
      if (action !== null) handleSendAction(action);
    };
  }, [drawValidAction, isActionLocked, playerView.myPlayerId, handleSendAction]);

  const handleTapPersonalDeck = useMemo(() => {
    if (!flipValidAction || isActionLocked) return undefined;
    return () => {
      const action = buildGameAction(flipValidAction, playerView.myPlayerId, null);
      if (action !== null) handleSendAction(action);
    };
  }, [flipValidAction, isActionLocked, playerView.myPlayerId, handleSendAction]);

  const tableTheme = useMemo(() => resolveTableTheme(playerView.ui), [playerView.ui]);

  // ─── Compact piles ──────────────────────────────────────────────
  const split = useMemo(() => splitCompactZones(playerView.zones), [playerView.zones]);
  const handPlayerView = useMemo<PlayerView>(
    () => ({ ...playerView, zones: split.handZones }),
    [playerView, split.handZones],
  );
  const discardCards = useMemo(() => visibleCards(split.discardZone), [split.discardZone]);
  const hasCompactZones =
    (split.discardZone?.cardCount ?? 0) > 0 || (split.deckZone?.cardCount ?? 0) > 0;

  // ─── Round end ──────────────────────────────────────────────────
  const isRoundEnd = playerView.currentPhase === "round_end";
  const myResult = playerView.scores[`result:${playerView.myPlayerId}`] ?? 0;
  const myScore = playerView.scores[playerView.myPlayerId] ?? 0;
  const npcScores = useMemo(() => getNpcScoreRows(playerView.scores), [playerView.scores]);

  const handleNewRound = useCallback(() => {
    const action = pickNewRoundAction(validActions);
    if (action === null) return;
    handleSendAction({
      type: "GAME_ACTION",
      action: { kind: "declare", playerId: playerView.myPlayerId, declaration: action.actionName },
    });
  }, [validActions, playerView.myPlayerId, handleSendAction]);

  return {
    ...split,
    tableTheme,
    selectedCard,
    showCardSelection: hasCardSelectionAction(validActions),
    highlightPlayable: hasPlayCardAction(validActions),
    handleCardSelect,
    handleQuickPlay,
    handleDrawFromDeck,
    handleTapPersonalDeck,
    handleSendAction,
    isActionLocked,
    actionFailure,
    turnPulse,
    handPlayerView,
    discardCards,
    hasCompactZones,
    isRoundEnd,
    myResult,
    myScore,
    npcScores,
    handleNewRound,
  };
}
