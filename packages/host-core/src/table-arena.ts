// ─── Table Arena Model ─────────────────────────────────────────────
// Pure spatial tabletop derivations shared by the browser 3D display and
// TV host: center clash cards (Hearts trick diamond, War battle duel),
// active-seat spotlight coordinates, and seat zone cleanup.

import type { Card, CardGameState, UIConfig } from "@card-engine/shared";
import type { PlayerSectionModel, ZoneViewModel } from "./use-game-table-model";

// ─── Center Clash Cards (Hearts Trick / War Battle) ────────────────

export interface ArenaClashCard {
  readonly zoneName: string;
  readonly playerIndex: number;
  readonly playerName: string;
  readonly isCurrentTurn: boolean;
  readonly card: Card;
  /** True when this card is currently winning a visible face-off (e.g. higher card in War). */
  readonly isLeading: boolean;
}

export interface TableArenaClash {
  readonly kind: "trick" | "battle";
  readonly title: string;
  readonly cards: readonly ArenaClashCard[];
  readonly consumedZoneNames: ReadonlySet<string>;
}

const DEFAULT_RANK_ORDER: Readonly<Record<string, number>> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "10": 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

function numericCardValue(card: Card, engineState: CardGameState): number {
  const configured = engineState.ruleset.deck.cardValues?.[card.rank];
  if (typeof configured === "number") return configured;
  if (configured && typeof configured === "object" && "high" in configured) {
    return configured.high;
  }
  return DEFAULT_RANK_ORDER[card.rank] ?? 0;
}

/**
 * Extracts per-player center clash zones (`trick:i` in Hearts, `battle:i`
 * in War) so the tabletop can render them together in the center felt arena
 * rather than scattered inside each player's seat panel.
 */
export function extractArenaClash(
  engineState: CardGameState,
  playerSections: readonly PlayerSectionModel[],
): TableArenaClash | null {
  let detectedKind: "trick" | "battle" | null = null;
  const consumed = new Set<string>();
  const rawCards: Omit<ArenaClashCard, "isLeading">[] = [];

  for (const section of playerSections) {
    for (const view of section.zoneViews) {
      const match = view.name.match(/^(trick|battle):(\d+)$/);
      if (!match) continue;
      detectedKind = match[1] as "trick" | "battle";
      consumed.add(view.name);

      for (const card of view.zone.cards) {
        if (!card.faceUp) continue;
        rawCards.push({
          zoneName: view.name,
          playerIndex: section.index,
          playerName: section.player.name,
          isCurrentTurn: section.isCurrentTurn,
          card,
        });
      }
    }
  }

  if (detectedKind === null) return null;

  // In a War battle duel with 2+ visible cards, highlight the strictly highest card.
  let winningValue = -Infinity;
  let uniqueWinner = false;
  if (detectedKind === "battle" && rawCards.length >= 2) {
    for (const entry of rawCards) {
      const val = numericCardValue(entry.card, engineState);
      if (val > winningValue) {
        winningValue = val;
        uniqueWinner = true;
      } else if (val === winningValue) {
        uniqueWinner = false;
      }
    }
  }

  const cards: ArenaClashCard[] = rawCards.map((entry) => ({
    ...entry,
    isLeading:
      detectedKind === "battle" &&
      uniqueWinner &&
      numericCardValue(entry.card, engineState) === winningValue,
  }));

  return {
    kind: detectedKind,
    title: detectedKind === "trick" ? "CURRENT TRICK" : "BATTLE ARENA",
    cards,
    consumedZoneNames: consumed,
  };
}

/** Removes clash zones already promoted to the center felt arena from a seat's zone list. */
export function filterSeatZones(
  zoneViews: readonly ZoneViewModel[],
  clash: TableArenaClash | null,
): readonly ZoneViewModel[] {
  if (!clash) return zoneViews;
  return zoneViews.filter((v) => !clash.consumedZoneNames.has(v.name));
}

// ─── Active Seat Spotlight Coordinates ─────────────────────────────

export interface SpotlightPoint {
  /** Normalized horizontal coordinate in [0, 1]. */
  readonly x: number;
  /** Normalized vertical coordinate in [0, 1]. */
  readonly y: number;
}

/**
 * Returns normalized viewport coordinates for the active player's seat so
 * the tabletop's ambient lamp spotlight smoothly tracks whose turn it is.
 */
export function seatSpotlightTarget(
  layout: UIConfig["layout"] | undefined,
  playerCount: number,
  activeIndex: number,
): SpotlightPoint {
  if (playerCount <= 0 || activeIndex < 0 || activeIndex >= playerCount) {
    return { x: 0.5, y: 0.45 };
  }

  if (layout === "linear" && playerCount === 2) {
    return activeIndex === 0 ? { x: 0.24, y: 0.54 } : { x: 0.76, y: 0.54 };
  }

  if (layout === "semicircle") {
    const t = playerCount === 1 ? 0.5 : activeIndex / (playerCount - 1);
    const x = 0.2 + t * 0.6;
    const arch = Math.sin(t * Math.PI) * 0.08;
    return { x, y: 0.72 + arch };
  }

  // Default circle / grid seating around the bottom-to-perimeter arc
  if (playerCount <= 4) {
    const t = playerCount === 1 ? 0.5 : activeIndex / (playerCount - 1);
    return { x: 0.18 + t * 0.64, y: 0.74 };
  }

  const cols = Math.ceil(playerCount / 2);
  const row = Math.floor(activeIndex / cols);
  const col = activeIndex % cols;
  const x = cols === 1 ? 0.5 : 0.2 + (col / (cols - 1)) * 0.6;
  const y = row === 0 ? 0.62 : 0.82;
  return { x, y };
}
