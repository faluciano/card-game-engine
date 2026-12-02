// ─── Game Table Screen ─────────────────────────────────────────────
// The main game display shown on the TV / host device. A thin React
// Native renderer over `useGameTableModel` from host-core: zones with
// cards, player info, phase indicator, scores, and the end-of-round /
// game-over overlay. The deal-in and flip animations use RN `Animated`
// with timing constants shared with the web display.

import React, { useEffect, useRef, useState } from "react";
import { Animated, Text, View } from "react-native";
import { useGameHost } from "@couch-kit/host";
import type { Card, HostAction, HostGameState } from "@card-engine/shared";
import {
  DEAL_DURATION_MS,
  DEAL_SLIDE_OFFSET,
  FLIP_DURATION_MS,
  TABLE_CARD_WIDTH,
  cardInkColor,
  fanStep,
  fitScale,
  formatZoneName,
  getCappedCardList,
  playerGridColumns,
  resolveTableBack,
  suitSymbol,
  useFlipOnReveal,
  useGameTableModel,
  useZoneModel,
  type ActiveSuitModel,
  type PlayerSectionModel,
  type ResultsOverlayModel,
  type ScoreRow,
  type StatusBarModel,
  type ZoneViewModel,
} from "@card-engine/host-core";
import { TVPressable } from "../components/TVPressable";
import { useHardwareBack } from "../hooks/use-hardware-back";
import { resultsStyles, styles } from "./GameTable.styles";

// ─── Component ─────────────────────────────────────────────────────

export function GameTable(): React.JSX.Element {
  const { state, dispatch } = useGameHost<HostGameState, HostAction>();
  const model = useGameTableModel(state, dispatch);
  const [isAskingToEnd, setIsAskingToEnd] = useState(false);
  const isShowingResults = model.kind === "table" && Boolean(model.overlay);

  // The remote's Back key never ends a game on one press: that would drop
  // every phone's game. See resolveTableBack.
  useHardwareBack(() => {
    if (model.kind !== "table") return false;
    switch (resolveTableBack({ isShowingResults, isAskingToEnd })) {
      case "back_to_menu":
        model.backToMenu();
        break;
      case "ask_to_end":
        setIsAskingToEnd(true);
        break;
      case "keep_playing":
        setIsAskingToEnd(false);
        break;
    }
    return true;
  });

  // Guard: must be on game_table with active engine state
  if (model.kind !== "table") {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{model.message}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: model.tableColor }]}>
      <StatusBar model={model.statusBar} />

      {/* A TV cannot scroll: the table is laid out at its natural height and
          scaled down to fit when the players need more room than the screen. */}
      <FitToScreen>
        <View style={styles.tableLayout}>
          {model.showSharedSection && (
            <SharedZones zones={model.sharedZones} activeSuit={model.activeSuit} />
          )}
          <PlayerZones sections={model.playerSections} />
          <ScoreBoard rows={model.scoreRows} />
        </View>
      </FitToScreen>

      {model.overlay && <ResultsOverlay overlay={model.overlay} onBackToMenu={model.backToMenu} />}
      {isAskingToEnd && !isShowingResults && (
        <EndGamePrompt onKeepPlaying={() => setIsAskingToEnd(false)} onEnd={model.backToMenu} />
      )}
    </View>
  );
}

// ─── End Game Prompt ───────────────────────────────────────────────

/** Asks before Back ends a game in progress. "Keep playing" takes focus. */
function EndGamePrompt({
  onKeepPlaying,
  onEnd,
}: {
  readonly onKeepPlaying: () => void;
  readonly onEnd: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayTitle}>END THIS GAME?</Text>
        <Text style={styles.overlayWinner}>
          Everyone's game ends and the TV returns to the menu.
        </Text>
        <View style={styles.overlayButtons}>
          <TVPressable
            style={[styles.overlayButton, styles.overlayButtonSecondary]}
            focusedStyle={styles.overlayButtonFocused}
            onPress={onKeepPlaying}
            hasTVPreferredFocus
            accessibilityLabel="Keep playing"
          >
            <Text style={styles.overlayButtonTextSecondary}>Keep Playing</Text>
          </TVPressable>
          <TVPressable
            style={[styles.overlayButton, styles.overlayButtonSecondary]}
            focusedStyle={styles.overlayButtonFocused}
            onPress={onEnd}
            accessibilityLabel="End game and return to the menu"
          >
            <Text style={styles.overlayButtonTextSecondary}>End Game</Text>
          </TVPressable>
        </View>
      </View>
    </View>
  );
}

// ─── Fit To Screen ─────────────────────────────────────────────────

/**
 * Lays its child out at natural height and scales it down (from the top
 * centre) until it fits the space left under the status bar. `onLayout`
 * reports untransformed sizes, so the scale never feeds back into the
 * measurement.
 */
function FitToScreen({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  const [availableHeight, setAvailableHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const scale = fitScale(availableHeight, contentHeight);

  return (
    <View
      style={styles.fitViewport}
      onLayout={(e) => setAvailableHeight(e.nativeEvent.layout.height)}
    >
      <View
        style={[styles.fitContent, { transform: [{ scale }] }]}
        onLayout={(e) => setContentHeight(e.nativeEvent.layout.height)}
      >
        {children}
      </View>
    </View>
  );
}

// ─── Status Bar ────────────────────────────────────────────────────

const StatusBar = React.memo(function StatusBar({
  model,
}: {
  readonly model: StatusBarModel;
}): React.JSX.Element {
  return (
    <View style={styles.statusBar}>
      <Text style={styles.phaseLabel}>Phase: {model.phaseLabel}</Text>
      <Text style={styles.statusLabel}>{model.statusLabel}</Text>
      {model.currentPlayerName !== null && (
        <Text style={styles.turnIndicator}>Turn: {model.currentPlayerName}</Text>
      )}
      <Text style={styles.turnNumber}>Round {model.turnNumber}</Text>
    </View>
  );
});

// ─── Shared Zones ──────────────────────────────────────────────────

const SharedZones = React.memo(function SharedZones({
  zones,
  activeSuit,
}: {
  readonly zones: readonly ZoneViewModel[];
  readonly activeSuit: ActiveSuitModel | null;
}): React.JSX.Element {
  return (
    <View style={styles.sectionFitted}>
      <Text style={styles.sectionTitle}>TABLE</Text>
      <View style={styles.zonesRow}>
        {zones.map((view) => (
          <ZoneDisplay key={view.name} view={view} />
        ))}
        {activeSuit && <ActiveSuitIndicator model={activeSuit} />}
      </View>
    </View>
  );
});

// ─── Player Zones ──────────────────────────────────────────────────

const PlayerZones = React.memo(function PlayerZones({
  sections,
}: {
  readonly sections: readonly PlayerSectionModel[];
}): React.JSX.Element | null {
  // Players sit side by side (two rows beyond four) so every panel — the
  // current player's above all — is on screen; a TV cannot scroll.
  const columns = playerGridColumns(sections.length);
  const panelWidth = `${100 / columns}%` as const;

  if (sections.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>PLAYERS</Text>
      <View style={styles.playerGrid}>
        {sections.map((section) => (
          <PlayerPanel key={section.player.id} section={section} width={panelWidth} />
        ))}
      </View>
    </View>
  );
});

// ─── Player Panel ──────────────────────────────────────────────────

const PlayerPanel = React.memo(function PlayerPanel({
  section,
  width,
}: {
  readonly section: PlayerSectionModel;
  readonly width: `${number}%`;
}): React.JSX.Element {
  const { player, zoneViews, isCurrentTurn, score, initial } = section;
  // Measured so a fanned hand can overlap its cards to fit the panel.
  const [panelWidth, setPanelWidth] = useState<number | null>(null);
  const rowWidth =
    panelWidth === null
      ? undefined
      : Math.max(
          TABLE_CARD_WIDTH,
          (panelWidth - PANEL_CHROME - ZONE_GAP * (zoneViews.length - 1)) /
            Math.max(zoneViews.length, 1) -
            ZONE_CHROME,
        );

  return (
    <View style={[styles.playerCell, { width }]}>
      <View
        onLayout={(e) => setPanelWidth(e.nativeEvent.layout.width)}
        style={[styles.playerSection, isCurrentTurn && styles.playerSectionActive]}
      >
        <View style={styles.playerHeader}>
          <View style={[styles.avatar, isCurrentTurn && styles.avatarActive]}>
            <Text style={[styles.avatarText, isCurrentTurn && styles.avatarTextActive]}>
              {initial}
            </Text>
          </View>
          <Text
            style={[styles.playerLabel, isCurrentTurn && styles.playerLabelActive]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {player.name}
          </Text>
          {score !== null && (
            <View style={styles.scoreChip}>
              <Text style={styles.scoreChipText}>{score}</Text>
            </View>
          )}
          {isCurrentTurn && (
            <View style={styles.turnBadge}>
              <Text style={styles.turnBadgeText}>TURN</Text>
            </View>
          )}
        </View>
        <View style={styles.zonesRow}>
          {zoneViews.map((view) => (
            <ZoneDisplay key={view.name} view={view} rowWidth={rowWidth} />
          ))}
        </View>
      </View>
    </View>
  );
});

/** Horizontal padding + border around a player panel's zones, in dp. */
const PANEL_CHROME = 2 * (8 + 1);
/** Gap between zones in a row (styles.zonesRow), in dp. */
const ZONE_GAP = 20;
/** Horizontal padding + border inside a zone box (styles.zone), in dp. */
const ZONE_CHROME = 2 * (10 + 2);

// ─── Zone Display ──────────────────────────────────────────────────

const ZoneDisplay = React.memo(function ZoneDisplay({
  view,
  rowWidth,
}: {
  readonly view: ZoneViewModel;
  /** Width a fanned row must fit; cards overlap to fit it. Unbounded when absent. */
  readonly rowWidth?: number;
}): React.JSX.Element {
  const { cards, mode, newCardStartIndex, toggleExpanded } = useZoneModel(
    view.name,
    view.zone,
    view.revealed,
  );

  // Only the top_only <-> fanned pair is toggled by a press; the other
  // modes are fixed, so they report no expanded state at all.
  const expanded = mode === "top_only" ? false : mode === "fanned" ? true : undefined;
  const zoneLabel = `${formatZoneName(view.name)} zone, ${cards.length} ${
    cards.length === 1 ? "card" : "cards"
  }`;

  return (
    <TVPressable
      style={styles.zone}
      focusedStyle={styles.zoneFocused}
      onPress={toggleExpanded}
      accessibilityLabel={zoneLabel}
      accessibilityHint={expanded === undefined ? undefined : "Toggles showing every card"}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
    >
      <Text style={styles.zoneName}>{formatZoneName(view.name)}</Text>
      <View style={styles.cardRow}>
        {mode === "empty" ? (
          <View style={styles.emptyZone}>
            <Text style={styles.emptyZoneText}>Empty</Text>
          </View>
        ) : mode === "discard" ? (
          <DiscardPile topCard={cards[0]!} count={cards.length} />
        ) : mode === "stack" ? (
          <StackedDeck count={cards.length} />
        ) : mode === "top_only" ? (
          <>
            <FlippableCardView card={cards[0]!} />
            <View style={styles.topCardMoreIndicator}>
              <Text style={styles.topCardMoreText}>+{cards.length - 1} more</Text>
            </View>
          </>
        ) : (
          <CappedCardList cards={cards} newCardStartIndex={newCardStartIndex} rowWidth={rowWidth} />
        )}
      </View>
    </TVPressable>
  );
});

// ─── Stacked Deck (collapsed face-down pile) ──────────────────────

const StackedDeck = React.memo(function StackedDeck({
  count,
}: {
  readonly count: number;
}): React.JSX.Element {
  return (
    <View style={styles.stackedDeck}>
      {/* Bottom shadow card */}
      <View style={[styles.card, styles.cardBack, styles.stackShadow2]} />
      {/* Middle shadow card */}
      <View style={[styles.card, styles.cardBack, styles.stackShadow1]} />
      {/* Top card */}
      <View style={[styles.card, styles.cardBack, styles.stackTop]}>
        <View style={styles.cardBackFrame} />
      </View>
      {/* Count badge: how many cards the backs stand for */}
      <View style={styles.stackBadge}>
        <Text style={styles.stackBadgeText}>{count}</Text>
      </View>
    </View>
  );
});

// ─── Discard Pile (collapsed face-up pile with count badge) ───────

const DiscardPile = React.memo(function DiscardPile({
  topCard,
  count,
}: {
  readonly topCard: Card;
  readonly count: number;
}): React.JSX.Element {
  return (
    <View style={styles.stackedDeck}>
      {/* Bottom shadow card */}
      {count >= 3 && (
        <View style={[styles.card, styles.cardFace, styles.stackShadow2, { opacity: 0.4 }]} />
      )}
      {/* Middle shadow card */}
      {count >= 2 && (
        <View style={[styles.card, styles.cardFace, styles.stackShadow1, { opacity: 0.7 }]} />
      )}
      {/* Top card — face-up */}
      <View style={styles.stackTop}>
        <FlippableCardView card={topCard} />
      </View>
      {/* Count badge */}
      <View style={styles.stackBadge}>
        <Text style={styles.stackBadgeText}>{count}</Text>
      </View>
    </View>
  );
});

// ─── Active Suit Indicator ─────────────────────────────────────────

const ActiveSuitIndicator = React.memo(function ActiveSuitIndicator({
  model,
}: {
  readonly model: ActiveSuitModel;
}): React.JSX.Element {
  return (
    <View style={styles.activeSuitContainer}>
      <Text style={styles.activeSuitLabel}>ACTIVE SUIT</Text>
      <Text style={[styles.activeSuitSymbol, { color: model.color }]}>{model.symbol}</Text>
      <Text style={[styles.activeSuitName, { color: model.color }]}>{model.name}</Text>
    </View>
  );
});

// ─── Capped Card List (with "+N more" overflow) ───────────────────

function CappedCardList({
  cards,
  newCardStartIndex,
  rowWidth,
}: {
  readonly cards: readonly Card[];
  readonly newCardStartIndex: number;
  readonly rowWidth?: number;
}): React.JSX.Element {
  const { hiddenCount, cards: visible } = getCappedCardList(cards, newCardStartIndex);
  // In a player panel the row must fit its share of the panel: overlap the
  // cards rather than wrap onto rows the screen has no room for.
  const step = rowWidth === undefined ? null : fanStep(visible.length, rowWidth);
  const overlap = step === null ? 0 : step - TABLE_CARD_WIDTH;

  const cardViews = visible.map(({ card, isNew, dealDelay }, i) => {
    const view = isNew ? (
      <AnimatedCardView key={card.id} card={card} delay={dealDelay} />
    ) : (
      <FlippableCardView key={card.id} card={card} />
    );
    return step === null ? (
      <React.Fragment key={card.id}>{view}</React.Fragment>
    ) : (
      <View key={card.id} style={i === 0 ? undefined : { marginLeft: overlap }}>
        {view}
      </View>
    );
  });

  return (
    <>
      {hiddenCount > 0 && (
        <View style={styles.moreIndicator}>
          <Text style={styles.moreIndicatorText}>+{hiddenCount} more</Text>
        </View>
      )}
      {step === null ? cardViews : <View style={styles.fannedRow}>{cardViews}</View>}
    </>
  );
}

// ─── Card View ─────────────────────────────────────────────────────

const CardView = React.memo(function CardView({
  card,
}: {
  readonly card: Card;
}): React.JSX.Element {
  if (!card.faceUp) {
    return (
      <View style={[styles.card, styles.cardBack]}>
        <View style={styles.cardBackFrame} />
      </View>
    );
  }

  const symbol = suitSymbol(card.suit);
  const ink = { color: cardInkColor(card) };

  return (
    <View style={[styles.card, styles.cardFace]}>
      <View style={styles.cardCorner}>
        <Text style={[styles.cardRank, ink]}>{card.rank}</Text>
        <Text style={[styles.cardSuit, ink]}>{symbol}</Text>
      </View>
      <Text style={[styles.cardPip, ink]}>{symbol}</Text>
    </View>
  );
});

// ─── Animated Card View ────────────────────────────────────────────

/**
 * Wraps a CardView with a slide-in + fade-in animation on mount.
 * Used for freshly dealt cards to create a dealing effect.
 */
const AnimatedCardView = React.memo(function AnimatedCardView({
  card,
  delay,
}: {
  readonly card: Card;
  readonly delay: number;
}): React.JSX.Element {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(DEAL_SLIDE_OFFSET)).current;

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: DEAL_DURATION_MS,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: DEAL_DURATION_MS,
        delay,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    // Stop the in-flight animation if the card unmounts mid-deal so the
    // timing callbacks never touch a detached Animated.Value.
    return () => animation.stop();
  }, [opacity, translateY, delay]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      <CardView card={card} />
    </Animated.View>
  );
});

// ─── Flippable Card View ───────────────────────────────────────────

/**
 * Wraps CardView with a 3D flip animation when faceUp changes
 * from false to true. Uses rotateY to simulate turning a card over.
 */
const FlippableCardView = React.memo(function FlippableCardView({
  card,
}: {
  readonly card: Card;
}): React.JSX.Element {
  const flipAnim = useRef(new Animated.Value(card.faceUp ? 1 : 0)).current;

  useFlipOnReveal(card.faceUp, () => {
    // Card just flipped face-up — animate
    flipAnim.setValue(0);
    Animated.timing(flipAnim, {
      toValue: 1,
      duration: FLIP_DURATION_MS,
      useNativeDriver: true,
    }).start();
  });

  const rotateY = flipAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ["0deg", "90deg", "0deg"],
  });

  // We can't conditionally render based on animated value, so we just
  // animate the rotation and let CardView render the current state.
  return (
    <Animated.View style={{ transform: [{ perspective: 800 }, { rotateY }] }}>
      <CardView card={card} />
    </Animated.View>
  );
});

// ─── Score Board ───────────────────────────────────────────────────

const ScoreBoard = React.memo(function ScoreBoard({
  rows,
}: {
  readonly rows: readonly ScoreRow[];
}): React.JSX.Element | null {
  if (rows.length === 0) return null;

  return (
    <View style={styles.sectionFitted}>
      <Text style={styles.sectionTitle}>SCORES</Text>
      <View style={styles.scoreBoard}>
        {rows.map(({ key, label, score }) => (
          <View key={key} style={styles.scoreRow}>
            <Text style={styles.scoreName}>{label}</Text>
            <Text style={styles.scoreValue}>{score}</Text>
          </View>
        ))}
      </View>
    </View>
  );
});

// ─── Results Overlay ───────────────────────────────────────────────

const ResultsOverlay = React.memo(function ResultsOverlay({
  overlay,
  onBackToMenu,
}: {
  readonly overlay: ResultsOverlayModel;
  readonly onBackToMenu: () => void;
}): React.JSX.Element {
  const backButton = (
    <View style={styles.overlayButtons}>
      <TVPressable
        style={[styles.overlayButton, styles.overlayButtonSecondary]}
        focusedStyle={styles.overlayButtonFocused}
        onPress={onBackToMenu}
        hasTVPreferredFocus
        accessibilityLabel="Back to menu"
      >
        <Text style={styles.overlayButtonTextSecondary}>Back to Menu</Text>
      </TVPressable>
    </View>
  );

  if (overlay.kind === "round_end") {
    // ── Round-end view: show per-player results ──
    return (
      <View style={styles.overlay} accessibilityViewIsModal>
        <View style={styles.overlayCard}>
          <Text style={styles.overlayTitle}>ROUND COMPLETE</Text>

          {/* Per-player results */}
          {overlay.players.map((row) => (
            <View key={row.playerId} style={resultsStyles.playerRow}>
              <Text style={resultsStyles.playerName} numberOfLines={1} ellipsizeMode="tail">
                {row.name}
              </Text>
              <Text style={resultsStyles.handValue}>{row.handValue}</Text>
              <View style={[resultsStyles.resultBadge, { backgroundColor: row.resultColor }]}>
                <Text style={resultsStyles.resultBadgeText}>{row.resultLabel}</Text>
              </View>
            </View>
          ))}

          {/* NPC / opponent scores */}
          {overlay.npcScores.length > 0 && (
            <>
              <View style={resultsStyles.divider} />
              {overlay.npcScores.map(({ label, score }) => (
                <View key={label} style={resultsStyles.npcRow}>
                  <Text style={resultsStyles.npcLabel}>{label}</Text>
                  <Text style={resultsStyles.npcScore}>{score}</Text>
                </View>
              ))}
            </>
          )}

          {/* Info text — phones trigger new round, not TV */}
          <Text style={resultsStyles.waitingText}>Waiting for players to start new round...</Text>

          {backButton}
        </View>
      </View>
    );
  }

  // ── Finished view ──
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayTitle}>GAME OVER</Text>
        <Text style={styles.overlayWinner}>
          {overlay.winnerName !== null ? `🏆 ${overlay.winnerName} wins!` : "It's a draw!"}
        </Text>

        {backButton}
      </View>
    </View>
  );
});
