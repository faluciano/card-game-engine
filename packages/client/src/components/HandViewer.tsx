// ─── Hand Viewer ───────────────────────────────────────────────────
// Renders table context zones (dealer hand, consolidated trick/battle
// arena) at the top and the player's own zones at the bottom:
//  - Primary hand uses the interactive 3D arched CardFan3D
//  - Hidden personal stacks (War deck/won, Hearts won) render as tactile
//    3D card stacks instead of giant grids of face-down cards
//  - Go Fish books collapse into neat grouped rank-book stacks
//  - Other seats' face-up hands (Blackjack) collapse into one compact row
//    each — name, total and a small fan — so the table fits a phone
//  - Blackjack hands display live computed hand totals

import type React from "react";
import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { Card, CardInstanceId, FilteredZoneState, PlayerView } from "@card-engine/shared";
import {
  computeBlackjackTotal,
  formatZoneName,
  groupCardsIntoBooks,
  isBlackjackTable,
  suitSymbol,
} from "@card-engine/host-core/catalog";
import { extractTableClashCards, isBooksZone, isHiddenStackZone } from "../lib/card-fan.js";
import { zoneLabel, zoneOwner } from "../lib/hand-zones.js";
import { CardMini } from "./CardMini.js";
import { CardFan3D } from "./CardFan3D.js";

interface HandViewerProps {
  readonly playerView: PlayerView;
  /** Called when the player taps a card in their own zone. */
  readonly onCardSelect?: (cardId: CardInstanceId, zoneName: string) => void;
  /** Called when the player drags/flicks up or double-taps a playable card. */
  readonly onQuickPlay?: (cardId: CardInstanceId, zoneName: string) => void;
  /** Called when the player taps their personal face-down deck (e.g. War Flip). */
  readonly onTapPersonalDeck?: () => void;
  /** The currently selected card ID (highlighted in the UI). */
  readonly selectedCardId?: CardInstanceId;
  /** Set of card IDs that are playable (satisfy play_card condition). */
  readonly playableCardIds?: ReadonlySet<string>;
}

const containerStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
  gap: 8,
  overflow: "hidden",
};

// The table scrolls on its own when there are many seats, so the
// player's own cards below it never leave the screen.
const topContextStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  flexShrink: 1,
  minHeight: 0,
  overflowY: "auto",
  overflowX: "hidden",
};

const personalAreaStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  marginTop: "auto",
  flexShrink: 0,
};

const zoneHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
};

const zoneLabelStyle: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: "rgba(230, 233, 238, 0.72)",
  textTransform: "uppercase",
  letterSpacing: 1.2,
};

const totalPillStyle: CSSProperties = {
  padding: "2px 9px",
  borderRadius: "var(--radius-pill)",
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: 0.4,
};

const cardsRowStyle: CSSProperties = {
  display: "flex",
  gap: 8,
  flexWrap: "wrap",
  justifyContent: "center",
  alignItems: "center",
};

const clashPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 6,
  padding: "8px 12px",
  borderRadius: "var(--radius-lg)",
  backgroundColor: "rgba(6, 18, 12, 0.42)",
  border: "1px solid rgba(231, 194, 106, 0.24)",
  boxShadow: "inset 0 2px 12px rgba(0, 0, 0, 0.35)",
};

const clashSlotStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 4,
};

const clashNameStyle: CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  color: "var(--color-text-muted)",
  maxWidth: 68,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const seatsPanelStyle: CSSProperties = {
  ...clashPanelStyle,
  alignItems: "stretch",
  gap: 4,
  padding: 6,
};

const seatRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "4px 6px",
  borderRadius: "var(--radius-md)",
  border: "1px solid transparent",
};

// The seat whose turn it is.
const activeSeatRowStyle: CSSProperties = {
  ...seatRowStyle,
  border: "1px solid rgba(231, 194, 106, 0.6)",
  backgroundColor: "rgba(231, 194, 106, 0.08)",
};

const seatLabelBlockStyle: CSSProperties = {
  width: 92,
  flexShrink: 0,
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: 3,
};

const seatNameStyle: CSSProperties = {
  maxWidth: "100%",
  fontSize: 13,
  fontWeight: 700,
  color: "var(--color-text)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

// Each card sits in a slot that may shrink below the card's width, so a
// long hand fans out (cards overlap) instead of wrapping onto a new line.
const seatFanStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  display: "flex",
};

const seatCardSlotStyle: CSSProperties = { flex: "0 1 42px", minWidth: 0 };
const seatLastCardSlotStyle: CSSProperties = { flex: "none" };

const stackRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 16,
  flexWrap: "wrap",
};

const stackButtonStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 6,
  background: "none",
  border: "none",
  padding: 4,
  color: "inherit",
  fontFamily: "inherit",
};

const stackVisualStyle: CSSProperties = {
  position: "relative",
  width: 68,
  height: 94,
};

const stackCountPillStyle: CSSProperties = {
  position: "absolute",
  top: -6,
  right: -8,
  minWidth: 24,
  height: 24,
  padding: "0 6px",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "var(--color-gold)",
  color: "#111",
  fontSize: 12,
  fontWeight: 800,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
  zIndex: 5,
};

const booksStripStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "center",
  gap: 6,
};

const bookChipStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "4px 10px",
  borderRadius: "var(--radius-pill)",
  backgroundColor: "rgba(231, 194, 106, 0.14)",
  border: "1px solid rgba(231, 194, 106, 0.4)",
  fontSize: 12,
  fontWeight: 700,
  color: "var(--color-gold)",
};

const emptyStyle: CSSProperties = {
  fontSize: 14,
  color: "var(--color-text-muted)",
  textAlign: "center",
  padding: 16,
};

function totalBadgeColors(isBlackjack: boolean, isBust: boolean): CSSProperties {
  if (isBlackjack) {
    return {
      ...totalPillStyle,
      backgroundColor: "rgba(231, 194, 106, 0.24)",
      border: "1px solid var(--color-gold)",
      color: "var(--color-gold)",
    };
  }
  if (isBust) {
    return {
      ...totalPillStyle,
      backgroundColor: "rgba(220, 53, 69, 0.25)",
      border: "1px solid var(--color-danger)",
      color: "#ff8a8a",
    };
  }
  return {
    ...totalPillStyle,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    border: "1px solid rgba(255, 255, 255, 0.2)",
    color: "#ffffff",
  };
}

/**
 * The host only sends a phone the cards it may see, so every card that
 * arrives counts as face-up for a total — a player's own Blackjack cards
 * are dealt without the faceUp flag. A hidden card arrives as null and
 * stays out of the total.
 */
function asSeen(cards: readonly (Card | null)[]): readonly (Card | null)[] {
  return cards.map((card) => (card && !card.faceUp ? { ...card, faceUp: true } : card));
}

/** Compact 3D stacked card deck for hidden personal piles (War deck/won, Hearts won). */
function PersonalCardStack({
  label,
  count,
  onTap,
  tapHint,
}: {
  readonly label: string;
  readonly count: number;
  readonly onTap?: () => void;
  readonly tapHint?: string;
}): React.JSX.Element {
  const depth = Math.min(3, Math.ceil(count / 6));
  const content = (
    <>
      <span style={zoneLabelStyle}>{label}</span>
      <div style={stackVisualStyle}>
        {depth >= 3 && (
          <div style={{ position: "absolute", top: 6, left: 6, opacity: 0.45 }}>
            <CardMini card={null} size="md" />
          </div>
        )}
        {depth >= 2 && (
          <div style={{ position: "absolute", top: 3, left: 3, opacity: 0.72 }}>
            <CardMini card={null} size="md" />
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            borderRadius: 9,
            boxShadow: onTap ? "0 0 16px rgba(231, 194, 106, 0.42)" : undefined,
          }}
        >
          <CardMini card={null} size="md" />
        </div>
        <span style={stackCountPillStyle}>{count}</span>
      </div>
      {tapHint && (
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: "var(--color-gold)",
            letterSpacing: 0.4,
          }}
        >
          {tapHint}
        </span>
      )}
    </>
  );

  if (onTap) {
    return (
      <button
        type="button"
        style={{ ...stackButtonStyle, cursor: "pointer" }}
        aria-label={`${label}, ${count} cards. ${tapHint ?? "Tap to play"}`}
        onClick={() => {
          navigator.vibrate?.(16);
          onTap();
        }}
      >
        {content}
      </button>
    );
  }

  return <div style={stackButtonStyle}>{content}</div>;
}

export function HandViewer({
  playerView,
  onCardSelect,
  onQuickPlay,
  onTapPersonalDeck,
  selectedCardId,
  playableCardIds,
}: HandViewerProps): React.JSX.Element {
  const { zones, myPlayerId, players, activePlayerId } = playerView;
  const myIndex = players.findIndex((p) => p.id === myPlayerId);
  const mySuffix = `:${myIndex}`;
  const blackjack = useMemo(() => isBlackjackTable(Object.keys(zones)), [zones]);

  // Consolidate per-player trick / battle zones into one center arena
  const clash = useMemo(
    () => extractTableClashCards(zones, players, myPlayerId),
    [zones, players, myPlayerId],
  );

  // Separate personal zones into: primary visible hands, books, and hidden stacks
  const { myVisibleHands, myBooksZones, myHiddenStacks } = useMemo(() => {
    const visibleHands: [string, FilteredZoneState][] = [];
    const booksZones: [string, FilteredZoneState][] = [];
    const hiddenStacks: [string, FilteredZoneState][] = [];

    for (const [name, zone] of Object.entries(zones)) {
      if (!name.endsWith(mySuffix) || zone.cardCount === 0) continue;
      if (clash.consumedZoneNames.has(name)) continue;

      if (isBooksZone(name)) {
        booksZones.push([name, zone]);
      } else if (isHiddenStackZone(zone)) {
        hiddenStacks.push([name, zone]);
      } else {
        visibleHands.push([name, zone]);
      }
    }
    return { myVisibleHands: visibleHands, myBooksZones: booksZones, myHiddenStacks: hiddenStacks };
  }, [zones, mySuffix, clash.consumedZoneNames]);

  // Other visible context zones: shared ones (Blackjack dealer_hand,
  // community cards) get a panel each; other seats' face-up hands share one
  // compact panel. Consolidated trick/battle zones and opponent books are
  // shown elsewhere.
  const { otherZones, seatZones } = useMemo(() => {
    const shared: [string, FilteredZoneState][] = [];
    const seats: [string, FilteredZoneState][] = [];
    for (const [name, zone] of Object.entries(zones)) {
      if (
        name.endsWith(mySuffix) ||
        clash.consumedZoneNames.has(name) ||
        isBooksZone(name) ||
        zone.cardCount === 0 ||
        !zone.cards.some((card) => card !== null)
      ) {
        continue;
      }
      (zoneOwner(name, players) ? seats : shared).push([name, zone]);
    }
    return { otherZones: shared, seatZones: seats };
  }, [zones, players, mySuffix, clash.consumedZoneNames]);

  const hasAnyCards =
    clash.cards.length > 0 ||
    otherZones.length > 0 ||
    seatZones.length > 0 ||
    myVisibleHands.length > 0 ||
    myBooksZones.length > 0 ||
    myHiddenStacks.length > 0;

  if (!hasAnyCards) {
    return (
      <div style={containerStyle}>
        <p style={emptyStyle}>No cards dealt yet</p>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      {/* Top Context: Consolidated Trick / Battle Arena + Dealer / Community zones */}
      <div style={topContextStyle}>
        {clash.cards.length > 0 && (
          <div style={clashPanelStyle}>
            <span style={zoneLabelStyle}>{clash.title}</span>
            <div style={cardsRowStyle}>
              {clash.cards.map((entry) => (
                <div key={entry.card.id} style={clashSlotStyle}>
                  <CardMini card={entry.card} size="sm" emphasized={entry.isMine} animateDeal />
                  <span
                    style={{
                      ...clashNameStyle,
                      color: entry.isMine ? "var(--color-gold)" : "var(--color-text-muted)",
                    }}
                  >
                    {entry.isMine ? "You" : entry.playerName}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {otherZones.map(([name, zone]) => {
          const total =
            blackjack && name === "dealer_hand" ? computeBlackjackTotal(asSeen(zone.cards)) : null;
          const displayCards =
            name === "dealer_hand"
              ? zone.cards
              : zone.cards.filter((card): card is Card => card !== null);

          return (
            <div key={name} style={clashPanelStyle}>
              <div style={zoneHeaderStyle}>
                <span style={zoneLabelStyle}>{formatZoneName(name)}</span>
                {total && (
                  <span style={totalBadgeColors(total.isBlackjack, total.isBust)}>
                    {total.label}
                  </span>
                )}
              </div>
              <div style={cardsRowStyle}>
                {displayCards.map((card, index) => (
                  <CardMini
                    key={card?.id ?? `dealer-hidden-${index}`}
                    card={card}
                    size="sm"
                    emphasized={
                      card !== null && name !== "dealer_hand" && index === displayCards.length - 1
                    }
                  />
                ))}
              </div>
            </div>
          );
        })}

        {seatZones.length > 0 && (
          <div style={seatsPanelStyle}>
            {seatZones.map(([name, zone]) => {
              const owner = zoneOwner(name, players);
              const total = blackjack ? computeBlackjackTotal(asSeen(zone.cards)) : null;
              const cards = zone.cards.filter((card): card is Card => card !== null);
              return (
                <div
                  key={name}
                  style={owner?.id === activePlayerId ? activeSeatRowStyle : seatRowStyle}
                >
                  <div style={seatLabelBlockStyle}>
                    <span style={seatNameStyle}>{zoneLabel(name, players, myPlayerId)}</span>
                    {total && (
                      <span style={totalBadgeColors(total.isBlackjack, total.isBust)}>
                        {total.label}
                      </span>
                    )}
                  </div>
                  <div style={seatFanStyle}>
                    {cards.map((card, index) => (
                      <div
                        key={card.id}
                        style={
                          index === cards.length - 1 ? seatLastCardSlotStyle : seatCardSlotStyle
                        }
                      >
                        <CardMini card={card} size="xs" />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Personal Area: Books, Collapsed Hidden Stacks, and 3D Fanned Hand */}
      <div style={personalAreaStyle}>
        {myBooksZones.map(([name, zone]) => {
          const books = groupCardsIntoBooks(zone.cards);
          return (
            <div
              key={name}
              style={{ display: "flex", flexDirection: "column", gap: 4 }}
              data-testid="own-zone"
            >
              <div style={zoneHeaderStyle}>
                <span style={zoneLabelStyle}>Your Books ({books.length})</span>
              </div>
              <div style={booksStripStyle}>
                {books.map((book) => (
                  <span key={book.rank} style={bookChipStyle}>
                    <span>{book.rank}</span>
                    <span style={{ opacity: 0.78, fontSize: 10 }}>
                      {book.cards.map((c) => suitSymbol(c.suit)).join("")}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          );
        })}

        {myHiddenStacks.length > 0 && (
          <div style={stackRowStyle} data-testid="own-zone">
            {myHiddenStacks.map(([name, zone]) => {
              const isDeck = name.startsWith("deck:");
              return (
                <PersonalCardStack
                  key={name}
                  label={zoneLabel(name, players, myPlayerId)}
                  count={zone.cardCount}
                  onTap={isDeck && onTapPersonalDeck ? onTapPersonalDeck : undefined}
                  tapHint={isDeck && onTapPersonalDeck ? "Tap to Flip" : undefined}
                />
              );
            })}
          </div>
        )}

        {myVisibleHands.map(([name, zone]) => {
          const total = blackjack ? computeBlackjackTotal(asSeen(zone.cards)) : null;
          return (
            <div
              key={name}
              style={{ display: "flex", flexDirection: "column", gap: 2 }}
              data-testid="own-zone"
            >
              <div style={zoneHeaderStyle}>
                <span style={zoneLabelStyle}>
                  {zoneLabel(name, players, myPlayerId)} · {zone.cardCount}
                </span>
                {total && (
                  <span style={totalBadgeColors(total.isBlackjack, total.isBust)}>
                    {total.label}
                  </span>
                )}
              </div>
              <CardFan3D
                cards={zone.cards}
                zoneName={name}
                selectedCardId={selectedCardId}
                onCardSelect={onCardSelect}
                onQuickPlay={onQuickPlay}
                playableCardIds={playableCardIds}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
