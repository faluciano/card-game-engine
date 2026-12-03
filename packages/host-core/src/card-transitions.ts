// ─── Card Transitions ──────────────────────────────────────────────
// Pure diffing of card positions & faceUp states between two snapshots
// of the table zones. Powers real spatial flight animations (dealing
// from a deck, playing into discard/trick, collecting tricks) across
// both the browser display and phone controller.

import type { Card } from "@card-engine/shared";

export interface ZoneCardSnapshot {
  readonly zoneName: string;
  readonly index: number;
  readonly faceUp: boolean;
  readonly card: Card;
}

export type CardTransitionKind = "dealt" | "moved" | "flipped";

export interface CardTransition {
  readonly cardId: string;
  readonly kind: CardTransitionKind;
  readonly fromZone: string | null;
  readonly toZone: string;
  readonly card: Card;
  readonly revealed: boolean;
}

/** Builds a lookup from card ID to its current zone, index, and faceUp flag. */
export function snapshotCardLocations(
  zones: Readonly<Record<string, readonly (Card | null)[]>>,
): ReadonlyMap<string, ZoneCardSnapshot> {
  const map = new Map<string, ZoneCardSnapshot>();
  for (const [zoneName, cards] of Object.entries(zones)) {
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (!card) continue;
      map.set(card.id, { zoneName, index: i, faceUp: card.faceUp, card });
    }
  }
  return map;
}

/**
 * Computes every card that moved between zones, newly appeared, or
 * flipped face-up between `prev` and `next`.
 */
export function diffCardTransitions(
  prev: ReadonlyMap<string, ZoneCardSnapshot>,
  next: ReadonlyMap<string, ZoneCardSnapshot>,
): readonly CardTransition[] {
  if (prev.size === 0) return [];

  const transitions: CardTransition[] = [];
  for (const [cardId, after] of next.entries()) {
    const before = prev.get(cardId);
    if (!before) {
      transitions.push({
        cardId,
        kind: "dealt",
        fromZone: null,
        toZone: after.zoneName,
        card: after.card,
        revealed: after.faceUp,
      });
      continue;
    }

    if (before.zoneName !== after.zoneName) {
      transitions.push({
        cardId,
        kind: "moved",
        fromZone: before.zoneName,
        toZone: after.zoneName,
        card: after.card,
        revealed: !before.faceUp && after.faceUp,
      });
      continue;
    }

    if (!before.faceUp && after.faceUp) {
      transitions.push({
        cardId,
        kind: "flipped",
        fromZone: before.zoneName,
        toZone: after.zoneName,
        card: after.card,
        revealed: true,
      });
    }
  }

  return transitions;
}
