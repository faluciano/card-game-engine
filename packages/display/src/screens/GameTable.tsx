// ─── Game Table Screen (3D Browser Display) ────────────────────────
// Interactive 3D perspective tabletop over `useGameTableModel` from
// host-core:
//  - Procedural canvas felt lighting, active-seat spotlight & confetti
//  - Perspective 3D casino table with wooden rail, brass inlay & 3D/2D
//    camera toggle + subtle mouse parallax
//  - Layout-aware seating (semicircle Blackjack, linear War duel,
//    circular Hearts / Crazy Eights / Go Fish)
//  - True two-sided 3D cards, volumetric decks, organic discard piles,
//    and parabolic spatial card-flight animations between zones.

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Card, HostAction, HostGameState } from "@card-engine/shared";
import {
  computeBlackjackTotal,
  extractArenaClash,
  filterSeatZones,
  formatZoneName,
  getCappedCardList,
  groupCardsIntoBooks,
  playerGridColumns,
  seatSpotlightTarget,
  suitSymbol,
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
import { Button } from "../components/Button.js";
import { TableFeltCanvas } from "../components/TableFeltCanvas.js";
import { DiscardPile3D, TableCard3D, VolumetricDeck3D } from "../components/TableCard3D.js";
import { CardFlightLayer } from "../components/CardFlightLayer.js";
import { resultsStyles, styles } from "./GameTable.styles.js";

// ─── Component ─────────────────────────────────────────────────────

export function GameTable({
  state,
  dispatch,
}: {
  readonly state: HostGameState;
  readonly dispatch: (action: HostAction) => void;
}): React.JSX.Element {
  const model = useGameTableModel(state, dispatch);
  const stageRef = useRef<HTMLDivElement>(null);
  const [camera3D, setCamera3D] = useState(true);
  const [parallax, setParallax] = useState<{ readonly rx: number; readonly ry: number }>({
    rx: 0,
    ry: 0,
  });

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!camera3D) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      setParallax({ rx: -ny * 3.5, ry: nx * 4.5 });
    },
    [camera3D],
  );

  const handlePointerLeave = useCallback(() => {
    setParallax({ rx: 0, ry: 0 });
  }, []);

  const clash = useMemo(() => {
    if (model.kind !== "table") return null;
    return extractArenaClash(model.engineState, model.playerSections);
  }, [model]);

  if (model.kind !== "table") {
    return (
      <div style={styles.container}>
        <div style={styles.errorText}>{model.message}</div>
      </div>
    );
  }

  const { engineState, tableTheme, hudBadges, isBlackjack } = model;
  const layout = engineState.ruleset.ui?.layout;
  const spotlight = seatSpotlightTarget(
    layout,
    model.playerSections.length,
    engineState.currentPlayerIndex,
  );
  const isCelebrating =
    model.overlay !== null &&
    (model.overlay.kind === "finished"
      ? model.overlay.winnerName !== null
      : model.overlay.players.some((p) => p.resultLabel === "WIN"));

  const baseTiltX = camera3D ? 15 : 0;
  const stageTransform = camera3D
    ? `rotateX(${(baseTiltX + parallax.rx).toFixed(2)}deg) rotateY(${parallax.ry.toFixed(2)}deg)`
    : "rotateX(0deg) rotateY(0deg)";

  const railStyle: CSSProperties = {
    ...styles.tableSurface3D,
    transform: stageTransform,
    background: `linear-gradient(155deg, ${tableTheme.railOuter} 0%, ${tableTheme.railInner} 100%)`,
    border: `1.5px solid ${tableTheme.railTrim}55`,
  };

  const feltWellStyle: CSSProperties = {
    ...styles.tableInnerFelt,
    background: `radial-gradient(ellipse 85% 78% at 50% 42%, ${tableTheme.surfaceCenter} 0%, ${tableTheme.surfaceMid} 62%, ${tableTheme.surfaceEdge} 100%)`,
  };

  return (
    <div
      ref={stageRef}
      style={styles.container}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Procedural felt grain + dynamic turn spotlight + celebration confetti */}
      <TableFeltCanvas theme={tableTheme} spotlight={spotlight} celebrating={isCelebrating} />

      {/* Spatial parabolic 3D card flights between zones */}
      <CardFlightLayer engineState={engineState} containerRef={stageRef} />

      <StatusBar
        gameName={engineState.ruleset.meta.name}
        model={model.statusBar}
        hudBadges={hudBadges}
        camera3D={camera3D}
        onToggleCamera={() => setCamera3D((prev) => !prev)}
      />

      {/* True 3D Perspective Casino Table */}
      <div style={styles.stageViewport}>
        <div style={railStyle}>
          <div style={feltWellStyle}>
            <div style={styles.inlaidPinstripe} aria-hidden="true" />

            {/* Top / Center Felt Arena: Shared Piles, Dealer Hand, Clash Arena & Active Suit */}
            {(model.showSharedSection || clash !== null) && (
              <TableArena
                sharedZones={model.sharedZones}
                activeSuit={model.activeSuit}
                clash={clash}
                theme={tableTheme}
                isBlackjack={isBlackjack}
              />
            )}

            {/* Player Seats arranged around the felt */}
            <PlayerSeats
              sections={model.playerSections}
              clash={clash}
              theme={tableTheme}
              layout={layout}
              isBlackjack={isBlackjack}
            />

            {/* Compact Score Ribbon */}
            <ScoreRibbon rows={model.scoreRows} />
          </div>
        </div>
      </div>

      {model.overlay && <ResultsOverlay overlay={model.overlay} onBackToMenu={model.backToMenu} />}
    </div>
  );
}

// ─── Status Bar ────────────────────────────────────────────────────

function hudBadgeStyle(badge: HudBadge): CSSProperties {
  const base: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    padding: "4px 12px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 0.4,
    whiteSpace: "nowrap",
  };
  switch (badge.tone) {
    case "gold":
      return {
        ...base,
        backgroundColor: "rgba(231, 194, 106, 0.2)",
        border: "1px solid rgba(231, 194, 106, 0.65)",
        color: "#f5de9b",
      };
    case "danger":
      return {
        ...base,
        backgroundColor: "rgba(220, 53, 69, 0.24)",
        border: "1px solid rgba(255, 107, 107, 0.55)",
        color: "#ff9b9b",
      };
    case "success":
      return {
        ...base,
        backgroundColor: "rgba(40, 167, 69, 0.22)",
        border: "1px solid rgba(72, 213, 121, 0.55)",
        color: "#86f5ad",
      };
    case "info":
      return {
        ...base,
        backgroundColor: "rgba(124, 77, 255, 0.2)",
        border: "1px solid rgba(164, 130, 255, 0.5)",
        color: "#dacbff",
      };
    default:
      return {
        ...base,
        backgroundColor: "rgba(255, 255, 255, 0.08)",
        border: "1px solid rgba(255, 255, 255, 0.16)",
        color: "#c5cdd8",
      };
  }
}

const StatusBar = React.memo(function StatusBar({
  gameName,
  model,
  hudBadges,
  camera3D,
  onToggleCamera,
}: {
  readonly gameName: string;
  readonly model: StatusBarModel;
  readonly hudBadges: readonly HudBadge[];
  readonly camera3D: boolean;
  readonly onToggleCamera: () => void;
}): React.JSX.Element {
  return (
    <div style={styles.statusBar}>
      <span style={styles.gameTitle}>{gameName}</span>
      <span style={styles.phasePill}>{model.phaseLabel}</span>
      {model.currentPlayerName !== null && (
        <span style={styles.turnIndicator}>
          <span style={styles.turnDot} />
          {model.currentPlayerName}
        </span>
      )}
      {hudBadges.length > 0 && (
        <div style={styles.hudBadgesRow}>
          {hudBadges.map((badge) => (
            <span
              key={badge.id}
              className={badge.pulse ? "hud-badge-pulse" : undefined}
              style={hudBadgeStyle(badge)}
            >
              {badge.label}
            </span>
          ))}
        </div>
      )}
      <div style={styles.statusRight}>
        <span style={styles.turnNumber}>Round {model.turnNumber}</span>
        <button
          type="button"
          style={styles.cameraToggle}
          onClick={onToggleCamera}
          aria-pressed={camera3D}
          aria-label={camera3D ? "Switch to top-down view" : "Switch to 3D table view"}
        >
          {camera3D ? "◈ 3D Table" : "▢ Top-Down"}
        </button>
      </div>
    </div>
  );
});

// ─── Table Arena (Shared Zones + Trick/Battle Clash) ───────────────

const TableArena = React.memo(function TableArena({
  sharedZones,
  activeSuit,
  clash,
  theme,
  isBlackjack,
}: {
  readonly sharedZones: readonly ZoneViewModel[];
  readonly activeSuit: ActiveSuitModel | null;
  readonly clash: TableArenaClash | null;
  readonly theme: TableTheme;
  readonly isBlackjack: boolean;
}): React.JSX.Element {
  return (
    <div style={styles.arenaSection}>
      <div style={styles.arenaRow}>
        {sharedZones.map((view) => (
          <ZoneDisplay key={view.name} view={view} theme={theme} isBlackjack={isBlackjack} />
        ))}
        {clash !== null && <ClashArenaWell clash={clash} />}
        {activeSuit && <ActiveSuitMedallion model={activeSuit} />}
      </div>
    </div>
  );
});

const ClashArenaWell = React.memo(function ClashArenaWell({
  clash,
}: {
  readonly clash: TableArenaClash;
}): React.JSX.Element {
  return (
    <div style={styles.clashWell}>
      <span style={styles.clashTitle}>{clash.title}</span>
      <div style={styles.clashCardsRow}>
        {clash.cards.length === 0 ? (
          <div style={styles.emptyZone}>
            <span style={styles.emptyZoneText}>{clash.kind === "battle" ? "Flip!" : "Lead"}</span>
          </div>
        ) : (
          clash.cards.map((entry: ArenaClashCard) => (
            <div key={entry.zoneName} data-zone-name={entry.zoneName} style={styles.clashSlot}>
              <TableCard3D
                card={entry.card}
                size={clash.kind === "battle" ? "lg" : "md"}
                highlighted={entry.isLeading}
                isNew
              />
              <span
                style={{
                  ...styles.clashOwnerLabel,
                  color: entry.isLeading ? "#f5de9b" : undefined,
                  border: entry.isLeading
                    ? "1px solid rgba(231, 194, 106, 0.7)"
                    : "1px solid transparent",
                }}
              >
                {entry.isLeading ? `★ ${entry.playerName}` : entry.playerName}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
});

// ─── Player Seats ──────────────────────────────────────────────────

function blackjackBadgeStyle(isBlackjack: boolean, isBust: boolean): CSSProperties {
  const base: CSSProperties = {
    padding: "2px 10px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 0.4,
  };
  if (isBlackjack) {
    return {
      ...base,
      backgroundColor: "rgba(231, 194, 106, 0.24)",
      border: "1px solid #e7c26a",
      color: "#f5de9b",
    };
  }
  if (isBust) {
    return {
      ...base,
      backgroundColor: "rgba(220, 53, 69, 0.28)",
      border: "1px solid #ff6b6b",
      color: "#ff9b9b",
    };
  }
  return {
    ...base,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    border: "1px solid rgba(255, 255, 255, 0.24)",
    color: "#ffffff",
  };
}

const PlayerSeats = React.memo(function PlayerSeats({
  sections,
  clash,
  theme,
  layout,
  isBlackjack,
}: {
  readonly sections: readonly PlayerSectionModel[];
  readonly clash: TableArenaClash | null;
  readonly theme: TableTheme;
  readonly layout: string | undefined;
  readonly isBlackjack: boolean;
}): React.JSX.Element | null {
  if (sections.length === 0) return null;

  const columns =
    layout === "linear" && sections.length === 2 ? 2 : playerGridColumns(sections.length);

  return (
    <div
      style={{
        ...styles.seatsGrid,
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      }}
    >
      {sections.map((section) => {
        const { player, zoneViews, isCurrentTurn, score, initial, index } = section;
        const visibleZones = filterSeatZones(zoneViews, clash);

        // Gentle semicircle arc lift for outer seats in Blackjack
        let arcOffset = 0;
        if (layout === "semicircle" && sections.length >= 3) {
          const t = (index / (sections.length - 1)) * 2 - 1;
          arcOffset = Math.round((1 - t * t) * 14);
        }

        const primaryHand = visibleZones.find((v) => v.name.startsWith("hand:"));
        const bjTotal =
          isBlackjack && primaryHand ? computeBlackjackTotal(primaryHand.zone.cards) : null;

        return (
          <div
            key={player.id}
            className={isCurrentTurn ? "seat-active-glow" : undefined}
            style={{
              ...styles.playerSeat,
              ...(isCurrentTurn ? styles.playerSeatActive : null),
              marginTop: arcOffset > 0 ? arcOffset : undefined,
            }}
          >
            <div style={styles.playerHeader}>
              <div style={{ ...styles.avatar, ...(isCurrentTurn ? styles.avatarActive : null) }}>
                <span
                  style={{
                    ...styles.avatarText,
                    ...(isCurrentTurn ? styles.avatarTextActive : null),
                  }}
                >
                  {initial}
                </span>
              </div>
              <span
                style={{
                  ...styles.playerLabel,
                  ...(isCurrentTurn ? styles.playerLabelActive : null),
                }}
              >
                {player.name}
              </span>
              {bjTotal && (
                <span style={blackjackBadgeStyle(bjTotal.isBlackjack, bjTotal.isBust)}>
                  {bjTotal.label}
                </span>
              )}
              {score !== null && !bjTotal && (
                <div style={styles.scoreChip}>
                  <span style={styles.scoreChipText}>{score}</span>
                </div>
              )}
              {isCurrentTurn && (
                <div style={styles.turnBadge}>
                  <span style={styles.turnBadgeText}>TURN</span>
                </div>
              )}
            </div>

            <div style={styles.seatZonesRow}>
              {visibleZones.map((view) => (
                <ZoneDisplay
                  key={view.name}
                  view={view}
                  theme={theme}
                  isBlackjack={false}
                  compact
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
});

// ─── Zone Display ──────────────────────────────────────────────────

const ZoneDisplay = React.memo(function ZoneDisplay({
  view,
  theme,
  isBlackjack,
  compact = false,
}: {
  readonly view: ZoneViewModel;
  readonly theme: TableTheme;
  readonly isBlackjack: boolean;
  readonly compact?: boolean;
}): React.JSX.Element {
  const { cards, mode, newCardStartIndex, toggleExpanded } = useZoneModel(
    view.name,
    view.zone,
    view.revealed,
  );

  // Compact Go Fish books into clean rank-book chips on the tabletop
  if (/^books:\d+$/.test(view.name)) {
    const books = groupCardsIntoBooks(cards);
    return (
      <div
        data-zone-name={view.name}
        style={{
          ...styles.zone,
          cursor: "default",
          backgroundColor: theme.zoneBg,
          border: `1px solid ${theme.zoneBorder}`,
        }}
      >
        <div style={styles.zoneName}>Books ({books.length})</div>
        {books.length === 0 ? (
          <span style={styles.emptyZoneText}>None yet</span>
        ) : (
          <div style={styles.booksRow}>
            {books.map((book) => (
              <span key={book.rank} style={styles.bookPill}>
                <span>{book.rank}</span>
                <span style={{ opacity: 0.78, fontSize: 10 }}>
                  {book.cards.map((c) => suitSymbol(c.suit)).join("")}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }

  const expanded = mode === "top_only" ? false : mode === "fanned" ? true : undefined;
  const zoneLabel = `${formatZoneName(view.name)} zone, ${cards.length} ${
    cards.length === 1 ? "card" : "cards"
  }`;
  const dealerTotal =
    isBlackjack && view.name === "dealer_hand" ? computeBlackjackTotal(cards) : null;
  const cardSize = compact ? "sm" : "md";

  return (
    <button
      type="button"
      data-zone-name={view.name}
      onClick={toggleExpanded}
      aria-label={zoneLabel}
      aria-expanded={expanded}
      style={{
        background: "none",
        margin: 0,
        font: "inherit",
        color: "inherit",
        textAlign: "inherit",
        ...styles.zone,
        backgroundColor: theme.zoneBg,
        border: `1px solid ${theme.zoneBorder}`,
      }}
    >
      <div style={styles.zoneHeaderRow}>
        <span style={styles.zoneName}>{formatZoneName(view.name)}</span>
        {dealerTotal && (
          <span style={blackjackBadgeStyle(dealerTotal.isBlackjack, dealerTotal.isBust)}>
            {dealerTotal.label}
          </span>
        )}
      </div>
      <div style={styles.cardRow}>
        {mode === "empty" ? (
          <div style={styles.emptyZone}>
            <span style={styles.emptyZoneText}>Empty</span>
          </div>
        ) : mode === "discard" ? (
          <DiscardPile3D cards={cards} size={cardSize} />
        ) : mode === "stack" ? (
          <VolumetricDeck3D count={cards.length} size={cardSize} />
        ) : mode === "top_only" ? (
          <>
            <TableCard3D card={cards[0]!} size={cardSize} />
            <div style={styles.moreIndicator}>
              <span style={styles.moreIndicatorText}>+{cards.length - 1}</span>
            </div>
          </>
        ) : (
          <CappedCardList
            cards={cards}
            newCardStartIndex={newCardStartIndex}
            size={cardSize}
            fanned={compact && cards.length > 4}
          />
        )}
      </div>
    </button>
  );
});

// ─── Active Suit Medallion ─────────────────────────────────────────

const ActiveSuitMedallion = React.memo(function ActiveSuitMedallion({
  model,
}: {
  readonly model: ActiveSuitModel;
}): React.JSX.Element {
  return (
    <div role="img" style={styles.activeSuitMedallion} aria-label={`Active suit: ${model.name}`}>
      <div style={styles.activeSuitLabel}>ACTIVE SUIT</div>
      <div style={{ ...styles.activeSuitSymbol, color: model.color }}>{model.symbol}</div>
      <div style={{ ...styles.activeSuitName, color: model.color }}>{model.name}</div>
    </div>
  );
});

// ─── Capped Card List ──────────────────────────────────────────────

function CappedCardList({
  cards,
  newCardStartIndex,
  size,
  fanned,
}: {
  readonly cards: readonly Card[];
  readonly newCardStartIndex: number;
  readonly size: "sm" | "md";
  readonly fanned: boolean;
}): React.JSX.Element {
  const { hiddenCount, cards: visible } = getCappedCardList(cards, newCardStartIndex);
  const overlapPx = fanned ? (size === "sm" ? -24 : -28) : 0;

  return (
    <>
      {hiddenCount > 0 && (
        <div style={styles.moreIndicator}>
          <span style={styles.moreIndicatorText}>+{hiddenCount}</span>
        </div>
      )}
      <div style={fanned ? styles.fannedCardRow : styles.cardRow}>
        {visible.map(({ card, isNew, dealDelay }, i) => (
          <div key={card.id} style={fanned && i > 0 ? { marginLeft: overlapPx } : undefined}>
            <TableCard3D card={card} size={size} isNew={isNew} dealDelay={dealDelay} />
          </div>
        ))}
      </div>
    </>
  );
}

// ─── Score Ribbon ──────────────────────────────────────────────────

const ScoreRibbon = React.memo(function ScoreRibbon({
  rows,
}: {
  readonly rows: readonly ScoreRow[];
}): React.JSX.Element | null {
  if (rows.length === 0) return null;

  return (
    <section style={styles.scoreRibbon} aria-label="Scores">
      {rows.map(({ key, label, score }) => (
        <div key={key} style={styles.scoreRibbonItem}>
          <span style={styles.scoreName}>{label}</span>
          <span style={styles.scoreValue}>{score}</span>
        </div>
      ))}
    </section>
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
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  const isRoundEnd = overlay.kind === "round_end";

  return (
    <div style={styles.overlay}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="overlay-pop"
        style={styles.overlayCard}
      >
        <div id={titleId} style={styles.overlayTitle}>
          {isRoundEnd ? "ROUND COMPLETE" : "GAME OVER"}
        </div>

        {overlay.kind === "round_end" ? (
          <RoundEndResults overlay={overlay} />
        ) : (
          <div style={styles.overlayWinner}>
            {overlay.winnerName !== null ? `🏆 ${overlay.winnerName} wins!` : "It's a draw!"}
          </div>
        )}

        <div style={styles.overlayButtons}>
          <Button
            label="Back to Menu"
            variant="secondary"
            onPress={onBackToMenu}
            style={styles.overlayButton}
            labelStyle={styles.overlayButtonText}
          />
        </div>
      </div>
    </div>
  );
});

function RoundEndResults({
  overlay,
}: {
  readonly overlay: Extract<ResultsOverlayModel, { readonly kind: "round_end" }>;
}): React.JSX.Element {
  return (
    <>
      {overlay.players.map((row) => (
        <div key={row.playerId} style={resultsStyles.playerRow}>
          <span style={resultsStyles.playerName}>{row.name}</span>
          <span style={resultsStyles.handValue}>{row.handValue}</span>
          <div style={{ ...resultsStyles.resultBadge, backgroundColor: row.resultColor }}>
            <span style={resultsStyles.resultBadgeText}>{row.resultLabel}</span>
          </div>
        </div>
      ))}

      {overlay.npcScores.length > 0 && (
        <>
          <div style={resultsStyles.divider} />
          {overlay.npcScores.map(({ label, score }) => (
            <div key={label} style={resultsStyles.npcRow}>
              <span style={resultsStyles.npcLabel}>{label}</span>
              <span style={resultsStyles.npcScore}>{score}</span>
            </div>
          ))}
        </>
      )}

      <div style={resultsStyles.waitingText}>Waiting for players to start new round...</div>
    </>
  );
}
