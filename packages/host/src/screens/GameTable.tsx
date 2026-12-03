// ─── Game Table Screen (Android TV Host) ───────────────────────────
// Tactile tabletop TV renderer over `useGameTableModel` from host-core.
// Tuned for silky 60fps on Google TV Streamers:
//  - Static SVG radial felt lighting backdrop (zero per-frame JS work)
//  - True two-sided 3D card flips (`useNativeDriver: true`)
//  - Native spring deal-in & pulsing golden active-seat spotlight
//  - Layout-aware center clash arena (Hearts tricks, War duels), compact
//    Go Fish books, and live Blackjack hand totals
//  - Preserves FitToScreen scaling, D-pad focus rings, and Back-key guard.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Text, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { useGameHost } from "@couch-kit/host";
import type { Card, HostAction, HostGameState } from "@card-engine/shared";
import {
  DEAL_DURATION_MS,
  DEAL_SLIDE_OFFSET,
  FLIP_DURATION_MS,
  TABLE_CARD_WIDTH,
  cardInkColor,
  computeBlackjackTotal,
  courtEmblem,
  extractArenaClash,
  fanStep,
  filterSeatZones,
  fitScale,
  formatZoneName,
  getCappedCardList,
  groupCardsIntoBooks,
  isCourtRank,
  playerGridColumns,
  resolveTableBack,
  suitSymbol,
  useFlipOnReveal,
  useGameTableModel,
  useZoneModel,
  type ActiveSuitModel,
  type ArenaClashCard,
  type HudBadge,
  type PlayerSectionModel,
  type ResultsOverlayModel,
  type ScoreRow,
  type StatusBarModel,
  type TableArenaClash,
  type TableTheme,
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

  const clash = useMemo(() => {
    if (model.kind !== "table") return null;
    return extractArenaClash(model.engineState, model.playerSections);
  }, [model]);

  if (model.kind !== "table") {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{model.message}</Text>
      </View>
    );
  }

  const { engineState, tableTheme, hudBadges, isBlackjack } = model;

  return (
    <View style={[styles.container, { backgroundColor: tableTheme.surfaceEdge }]}>
      <TableBackdropSvg theme={tableTheme} />

      <StatusBar
        gameName={engineState.ruleset.meta.name}
        model={model.statusBar}
        hudBadges={hudBadges}
      />

      {/* A TV cannot scroll: the table is laid out at its natural height and
          scaled down to fit when the players need more room than the screen. */}
      <FitToScreen>
        <View style={[styles.tableRailOuter, { backgroundColor: tableTheme.railOuter }]}>
          <View style={[styles.tableFeltInner, { backgroundColor: tableTheme.surfaceMid }]}>
            {(model.showSharedSection || clash !== null) && (
              <SharedZones
                zones={model.sharedZones}
                activeSuit={model.activeSuit}
                clash={clash}
                isBlackjack={isBlackjack}
              />
            )}
            <PlayerZones sections={model.playerSections} clash={clash} isBlackjack={isBlackjack} />
            <ScoreBoard rows={model.scoreRows} />
          </View>
        </View>
      </FitToScreen>

      {model.overlay && <ResultsOverlay overlay={model.overlay} onBackToMenu={model.backToMenu} />}
      {isAskingToEnd && !isShowingResults && (
        <EndGamePrompt onKeepPlaying={() => setIsAskingToEnd(false)} onEnd={model.backToMenu} />
      )}
    </View>
  );
}

// ─── Radial Felt Backdrop (Zero per-frame CPU overhead) ────────────

const TableBackdropSvg = React.memo(function TableBackdropSvg({
  theme,
}: {
  readonly theme: TableTheme;
}): React.JSX.Element {
  return (
    <View style={styles.backdropLayer} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="tableFeltGrad" cx="50%" cy="38%" rx="68%" ry="68%">
            <Stop offset="0%" stopColor={theme.surfaceCenter} stopOpacity="1" />
            <Stop offset="58%" stopColor={theme.surfaceMid} stopOpacity="1" />
            <Stop offset="100%" stopColor={theme.surfaceEdge} stopOpacity="1" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#tableFeltGrad)" />
      </Svg>
    </View>
  );
});

// ─── End Game Prompt ───────────────────────────────────────────────

function EndGamePrompt({
  onKeepPlaying,
  onEnd,
}: {
  readonly onKeepPlaying: () => void;
  readonly onEnd: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.overlay}>
      <SpringOverlayCard>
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
      </SpringOverlayCard>
    </View>
  );
}

// ─── Fit To Screen ─────────────────────────────────────────────────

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

function hudBadgeColors(tone: HudBadge["tone"]): {
  readonly bg: string;
  readonly border: string;
  readonly text: string;
} {
  switch (tone) {
    case "gold":
      return {
        bg: "rgba(231, 194, 106, 0.2)",
        border: "rgba(231, 194, 106, 0.65)",
        text: "#f5de9b",
      };
    case "danger":
      return {
        bg: "rgba(220, 53, 69, 0.24)",
        border: "rgba(255, 107, 107, 0.55)",
        text: "#ff9b9b",
      };
    case "success":
      return {
        bg: "rgba(40, 167, 69, 0.22)",
        border: "rgba(72, 213, 121, 0.55)",
        text: "#86f5ad",
      };
    case "info":
      return {
        bg: "rgba(124, 77, 255, 0.2)",
        border: "rgba(164, 130, 255, 0.5)",
        text: "#dacbff",
      };
    default:
      return {
        bg: "rgba(255, 255, 255, 0.08)",
        border: "rgba(255, 255, 255, 0.16)",
        text: "#c5cdd8",
      };
  }
}

const StatusBar = React.memo(function StatusBar({
  gameName,
  model,
  hudBadges,
}: {
  readonly gameName: string;
  readonly model: StatusBarModel;
  readonly hudBadges: readonly HudBadge[];
}): React.JSX.Element {
  return (
    <View style={styles.statusBar}>
      <Text style={styles.gameTitle}>{gameName}</Text>
      <View style={styles.phasePill}>
        <Text style={styles.phaseLabel}>{model.phaseLabel}</Text>
      </View>
      {model.currentPlayerName !== null && (
        <View style={styles.turnIndicatorPill}>
          <View style={styles.turnDot} />
          <Text style={styles.turnIndicator}>{model.currentPlayerName}</Text>
        </View>
      )}
      {hudBadges.length > 0 && (
        <View style={styles.hudBadgesRow}>
          {hudBadges.map((badge) => {
            const palette = hudBadgeColors(badge.tone);
            return (
              <View
                key={badge.id}
                style={[
                  styles.hudBadge,
                  { backgroundColor: palette.bg, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.hudBadgeText, { color: palette.text }]}>{badge.label}</Text>
              </View>
            );
          })}
        </View>
      )}
      <Text style={styles.turnNumber}>Round {model.turnNumber}</Text>
    </View>
  );
});

// ─── Shared Zones & Center Clash Arena ─────────────────────────────

const SharedZones = React.memo(function SharedZones({
  zones,
  activeSuit,
  clash,
  isBlackjack,
}: {
  readonly zones: readonly ZoneViewModel[];
  readonly activeSuit: ActiveSuitModel | null;
  readonly clash: TableArenaClash | null;
  readonly isBlackjack: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.sectionFitted}>
      <View style={styles.zonesRow}>
        {zones.map((view) => (
          <ZoneDisplay key={view.name} view={view} isBlackjack={isBlackjack} />
        ))}
        {clash !== null && <ClashArenaWell clash={clash} />}
        {activeSuit && <ActiveSuitIndicator model={activeSuit} />}
      </View>
    </View>
  );
});

const ClashArenaWell = React.memo(function ClashArenaWell({
  clash,
}: {
  readonly clash: TableArenaClash;
}): React.JSX.Element {
  return (
    <View style={styles.clashWell}>
      <Text style={styles.clashTitle}>{clash.title}</Text>
      <View style={styles.clashCardsRow}>
        {clash.cards.length === 0 ? (
          <View style={styles.emptyZone}>
            <Text style={styles.emptyZoneText}>{clash.kind === "battle" ? "Flip!" : "Lead"}</Text>
          </View>
        ) : (
          clash.cards.map((entry: ArenaClashCard) => (
            <View key={entry.zoneName} style={styles.clashSlot}>
              <AnimatedCardView card={entry.card} delay={0} highlighted={entry.isLeading} />
              <View
                style={[styles.clashOwnerChip, entry.isLeading && styles.clashOwnerChipLeading]}
              >
                <Text
                  style={[styles.clashOwnerText, entry.isLeading && styles.clashOwnerTextLeading]}
                  numberOfLines={1}
                >
                  {entry.isLeading ? `★ ${entry.playerName}` : entry.playerName}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>
    </View>
  );
});

// ─── Player Zones ──────────────────────────────────────────────────

const PlayerZones = React.memo(function PlayerZones({
  sections,
  clash,
  isBlackjack,
}: {
  readonly sections: readonly PlayerSectionModel[];
  readonly clash: TableArenaClash | null;
  readonly isBlackjack: boolean;
}): React.JSX.Element | null {
  const columns = playerGridColumns(sections.length);
  const panelWidth = `${100 / columns}%` as const;

  if (sections.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={styles.playerGrid}>
        {sections.map((section) => (
          <PlayerPanel
            key={section.player.id}
            section={section}
            width={panelWidth}
            clash={clash}
            isBlackjack={isBlackjack}
          />
        ))}
      </View>
    </View>
  );
});

// ─── Player Panel ──────────────────────────────────────────────────

function blackjackPillColors(
  isBlackjack: boolean,
  isBust: boolean,
): {
  readonly bg: string;
  readonly border: string;
  readonly text: string;
} {
  if (isBlackjack) {
    return { bg: "rgba(231, 194, 106, 0.24)", border: "#e7c26a", text: "#f5de9b" };
  }
  if (isBust) {
    return { bg: "rgba(220, 53, 69, 0.28)", border: "#ff6b6b", text: "#ff9b9b" };
  }
  return { bg: "rgba(255, 255, 255, 0.14)", border: "rgba(255, 255, 255, 0.28)", text: "#ffffff" };
}

const PlayerPanel = React.memo(function PlayerPanel({
  section,
  width,
  clash,
  isBlackjack,
}: {
  readonly section: PlayerSectionModel;
  readonly width: `${number}%`;
  readonly clash: TableArenaClash | null;
  readonly isBlackjack: boolean;
}): React.JSX.Element {
  const { player, zoneViews, isCurrentTurn, score, initial } = section;
  const visibleZones = useMemo(() => filterSeatZones(zoneViews, clash), [zoneViews, clash]);

  // Subtle native-driver pulsing spotlight border when this seat holds the turn
  const haloOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isCurrentTurn) {
      haloOpacity.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloOpacity, {
          toValue: 0.9,
          duration: 950,
          useNativeDriver: true,
        }),
        Animated.timing(haloOpacity, {
          toValue: 0.28,
          duration: 950,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isCurrentTurn, haloOpacity]);

  const [panelWidth, setPanelWidth] = useState<number | null>(null);
  const rowWidth =
    panelWidth === null
      ? undefined
      : Math.max(
          TABLE_CARD_WIDTH,
          (panelWidth - PANEL_CHROME - ZONE_GAP * (visibleZones.length - 1)) /
            Math.max(visibleZones.length, 1) -
            ZONE_CHROME,
        );

  const primaryHand = visibleZones.find((v) => v.name.startsWith("hand:"));
  const bjTotal = isBlackjack && primaryHand ? computeBlackjackTotal(primaryHand.zone.cards) : null;
  const bjColors = bjTotal ? blackjackPillColors(bjTotal.isBlackjack, bjTotal.isBust) : null;

  return (
    <View style={[styles.playerCell, { width }]}>
      <View
        onLayout={(e) => setPanelWidth(e.nativeEvent.layout.width)}
        style={[styles.playerSection, isCurrentTurn && styles.playerSectionActive]}
      >
        {isCurrentTurn && (
          <Animated.View
            pointerEvents="none"
            style={[styles.turnHaloBorder, { opacity: haloOpacity }]}
          />
        )}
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
          {bjTotal && bjColors && (
            <View
              style={[
                styles.totalBadge,
                { backgroundColor: bjColors.bg, borderColor: bjColors.border },
              ]}
            >
              <Text style={[styles.totalBadgeText, { color: bjColors.text }]}>{bjTotal.label}</Text>
            </View>
          )}
          {score !== null && !bjTotal && (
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
          {visibleZones.map((view) => (
            <ZoneDisplay key={view.name} view={view} rowWidth={rowWidth} isBlackjack={false} />
          ))}
        </View>
      </View>
    </View>
  );
});

const PANEL_CHROME = 2 * (8 + 2);
const ZONE_GAP = 16;
const ZONE_CHROME = 2 * (9 + 2);

// ─── Zone Display ──────────────────────────────────────────────────

const ZoneDisplay = React.memo(function ZoneDisplay({
  view,
  rowWidth,
  isBlackjack,
}: {
  readonly view: ZoneViewModel;
  readonly rowWidth?: number;
  readonly isBlackjack: boolean;
}): React.JSX.Element {
  const { cards, mode, newCardStartIndex, toggleExpanded } = useZoneModel(
    view.name,
    view.zone,
    view.revealed,
  );

  // Compact Go Fish books into clean rank chips so TV seats stay crisp
  if (/^books:\d+$/.test(view.name)) {
    const books = groupCardsIntoBooks(cards);
    return (
      <View style={styles.zone}>
        <View style={styles.zoneHeaderRow}>
          <Text style={styles.zoneName}>Books ({books.length})</Text>
        </View>
        {books.length === 0 ? (
          <Text style={styles.emptyZoneText}>None</Text>
        ) : (
          <View style={styles.booksRow}>
            {books.map((book) => (
              <View key={book.rank} style={styles.bookPill}>
                <Text style={styles.bookPillText}>
                  {book.rank} {book.cards.map((c) => textSuitSymbol(c.suit)).join("")}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  }

  const expanded = mode === "top_only" ? false : mode === "fanned" ? true : undefined;
  const zoneLabel = `${formatZoneName(view.name)} zone, ${cards.length} ${
    cards.length === 1 ? "card" : "cards"
  }`;
  const dealerTotal =
    isBlackjack && view.name === "dealer_hand" ? computeBlackjackTotal(cards) : null;
  const dealerColors = dealerTotal
    ? blackjackPillColors(dealerTotal.isBlackjack, dealerTotal.isBust)
    : null;

  return (
    <TVPressable
      style={styles.zone}
      focusedStyle={styles.zoneFocused}
      onPress={toggleExpanded}
      accessibilityLabel={zoneLabel}
      accessibilityHint={expanded === undefined ? undefined : "Toggles showing every card"}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
    >
      <View style={styles.zoneHeaderRow}>
        <Text style={styles.zoneName}>{formatZoneName(view.name)}</Text>
        {dealerTotal && dealerColors && (
          <View
            style={[
              styles.totalBadge,
              { backgroundColor: dealerColors.bg, borderColor: dealerColors.border },
            ]}
          >
            <Text style={[styles.totalBadgeText, { color: dealerColors.text }]}>
              {dealerTotal.label}
            </Text>
          </View>
        )}
      </View>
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
            <View style={styles.moreIndicator}>
              <Text style={styles.moreIndicatorText}>+{cards.length - 1}</Text>
            </View>
          </>
        ) : (
          <CappedCardList cards={cards} newCardStartIndex={newCardStartIndex} rowWidth={rowWidth} />
        )}
      </View>
    </TVPressable>
  );
});

// ─── Volumetric Stacked Deck ───────────────────────────────────────

const StackedDeck = React.memo(function StackedDeck({
  count,
}: {
  readonly count: number;
}): React.JSX.Element {
  return (
    <View style={styles.stackedDeck}>
      <View style={[styles.card, styles.stackEdgeBase]} />
      {count >= 6 && <View style={[styles.card, styles.cardBack, styles.stackShadow1]} />}
      <View style={[styles.card, styles.cardBack, styles.stackTop]}>
        <View style={styles.cardBackFrame}>
          <View style={styles.cardBackDiamond} />
        </View>
      </View>
      <View style={styles.stackBadge}>
        <Text style={styles.stackBadgeText}>{count}</Text>
      </View>
    </View>
  );
});

// ─── Organic Discard Pile ──────────────────────────────────────────

const DiscardPile = React.memo(function DiscardPile({
  topCard,
  count,
}: {
  readonly topCard: Card;
  readonly count: number;
}): React.JSX.Element {
  return (
    <View style={styles.stackedDeck}>
      {count >= 3 && <View style={[styles.card, styles.cardFace, styles.stackShadow2]} />}
      {count >= 2 && <View style={[styles.card, styles.cardFace, styles.stackShadow1]} />}
      <View style={styles.stackTop}>
        <FlippableCardView card={topCard} highlighted />
      </View>
      <View style={styles.stackBadge}>
        <Text style={styles.stackBadgeText}>{count}</Text>
      </View>
    </View>
  );
});

// ─── Suit Glyphs ───────────────────────────────────────────────────

// Android draws ♠ ♣ ♥ ♦ with the color emoji font, which ignores the Text
// color: a black ♣ on the dark suit medallion all but disappears. U+FE0E
// (variation selector 15) asks for the monochrome text glyph instead.
const TEXT_PRESENTATION = "\uFE0E";

function withTextPresentation(symbol: string): string {
  return symbol ? `${symbol}${TEXT_PRESENTATION}` : symbol;
}

function textSuitSymbol(suit: string): string {
  return withTextPresentation(suitSymbol(suit));
}

// ─── Active Suit Medallion ─────────────────────────────────────────

const ActiveSuitIndicator = React.memo(function ActiveSuitIndicator({
  model,
}: {
  readonly model: ActiveSuitModel;
}): React.JSX.Element {
  return (
    <View style={styles.activeSuitContainer}>
      <Text style={styles.activeSuitLabel}>SUIT</Text>
      <Text style={[styles.activeSuitSymbol, { color: model.color }]}>
        {withTextPresentation(model.symbol)}
      </Text>
      <Text style={[styles.activeSuitName, { color: model.color }]}>{model.name}</Text>
    </View>
  );
});

// ─── Capped Card List ──────────────────────────────────────────────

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
          <Text style={styles.moreIndicatorText}>+{hiddenCount}</Text>
        </View>
      )}
      {step === null ? cardViews : <View style={styles.fannedRow}>{cardViews}</View>}
    </>
  );
}

// ─── Crafted Card Faces ────────────────────────────────────────────

const CardBackFace = React.memo(function CardBackFace(): React.JSX.Element {
  return (
    <View style={[styles.card, styles.cardBack]}>
      <View style={styles.cardBackFrame}>
        <View style={styles.cardBackDiamond} />
      </View>
    </View>
  );
});

const CardFrontFace = React.memo(function CardFrontFace({
  card,
  highlighted = false,
}: {
  readonly card: Card;
  readonly highlighted?: boolean;
}): React.JSX.Element {
  const symbol = textSuitSymbol(card.suit);
  const ink = { color: cardInkColor(card) };
  const emblem = courtEmblem(card.rank);
  const court = isCourtRank(card.rank);

  return (
    <View style={[styles.card, styles.cardFace, highlighted && styles.cardFaceHighlighted]}>
      <View style={styles.cardCornerTop}>
        <Text style={[styles.cardRank, ink]}>{card.rank}</Text>
        <Text style={[styles.cardSuit, ink]}>{symbol}</Text>
      </View>

      {court && emblem ? (
        <View style={styles.courtBadge}>
          <Text style={[styles.courtEmblem, ink]}>{emblem}</Text>
          <Text style={[styles.courtSuit, ink]}>{symbol}</Text>
        </View>
      ) : (
        <Text style={[styles.cardPip, ink]}>{symbol}</Text>
      )}

      <View style={styles.cardCornerBottom}>
        <Text style={[styles.cardRank, ink]}>{card.rank}</Text>
        <Text style={[styles.cardSuit, ink]}>{symbol}</Text>
      </View>
    </View>
  );
});

const CardView = React.memo(function CardView({
  card,
  highlighted = false,
}: {
  readonly card: Card;
  readonly highlighted?: boolean;
}): React.JSX.Element {
  if (!card.faceUp) return <CardBackFace />;
  return <CardFrontFace card={card} highlighted={highlighted} />;
});

// ─── Spring Deal-In Card View (useNativeDriver: true) ──────────────

const AnimatedCardView = React.memo(function AnimatedCardView({
  card,
  delay,
  highlighted = false,
}: {
  readonly card: Card;
  readonly delay: number;
  readonly highlighted?: boolean;
}): React.JSX.Element {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(DEAL_SLIDE_OFFSET - 8)).current;
  const scale = useRef(new Animated.Value(0.86)).current;

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: DEAL_DURATION_MS,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          friction: 7,
          tension: 90,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          friction: 7,
          tension: 95,
          useNativeDriver: true,
        }),
      ]),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, translateY, scale, delay]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }, { scale }] }}>
      <CardView card={card} highlighted={highlighted} />
    </Animated.View>
  );
});

// ─── True Two-Sided 3D Flippable Card View (useNativeDriver: true) ─

const FlippableCardView = React.memo(function FlippableCardView({
  card,
  highlighted = false,
}: {
  readonly card: Card;
  readonly highlighted?: boolean;
}): React.JSX.Element {
  // 0 = face-down (back facing camera), 1 = face-up (front facing camera)
  const flipAnim = useRef(new Animated.Value(card.faceUp ? 1 : 0)).current;

  useFlipOnReveal(card.faceUp, () => {
    flipAnim.setValue(0);
    const anim = Animated.timing(flipAnim, {
      toValue: 1,
      duration: FLIP_DURATION_MS + 40,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  });

  // Keep non-reveal transitions (e.g. face-up -> face-down) in sync immediately
  useEffect(() => {
    if (!card.faceUp) {
      flipAnim.setValue(0);
    }
  }, [card.faceUp, flipAnim]);

  const frontRotateY = flipAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["180deg", "360deg"],
  });
  const backRotateY = flipAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });
  const liftScale = flipAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.12, 1],
  });

  return (
    <View style={styles.cardFlipper}>
      <Animated.View
        style={[
          styles.cardSide,
          { transform: [{ perspective: 900 }, { rotateY: backRotateY }, { scale: liftScale }] },
        ]}
      >
        <CardBackFace />
      </Animated.View>
      <Animated.View
        style={[
          styles.cardSide,
          { transform: [{ perspective: 900 }, { rotateY: frontRotateY }, { scale: liftScale }] },
        ]}
      >
        <CardFrontFace card={card} highlighted={highlighted} />
      </Animated.View>
    </View>
  );
});

// ─── Score Ribbon ──────────────────────────────────────────────────

const ScoreBoard = React.memo(function ScoreBoard({
  rows,
}: {
  readonly rows: readonly ScoreRow[];
}): React.JSX.Element | null {
  if (rows.length === 0) return null;

  return (
    <View style={styles.sectionFitted}>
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

// ─── Spring Overlay Card (useNativeDriver: true) ───────────────────

function SpringOverlayCard({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const scale = useRef(new Animated.Value(0.88)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 7, tension: 85, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [scale, opacity]);

  return (
    <Animated.View style={[styles.overlayCard, { opacity, transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
}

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
    return (
      <View style={styles.overlay} accessibilityViewIsModal>
        <SpringOverlayCard>
          <Text style={styles.overlayTitle}>ROUND COMPLETE</Text>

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

          <Text style={resultsStyles.waitingText}>Waiting for players to start new round...</Text>

          {backButton}
        </SpringOverlayCard>
      </View>
    );
  }

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <SpringOverlayCard>
        <Text style={styles.overlayTitle}>GAME OVER</Text>
        <Text style={styles.overlayWinner}>
          {overlay.winnerName !== null ? `🏆 ${overlay.winnerName} wins!` : "It's a draw!"}
        </Text>

        {backButton}
      </SpringOverlayCard>
    </View>
  );
});
