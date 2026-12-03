// ─── 3D Card Fan & Hand Layout Logic ───────────────────────────────
// Pure math and zone-grouping helpers for the tactile phone hand:
// arched card fan geometry, drag/flick-to-play gesture thresholds,
// collapsed hidden stacks (War deck / Hearts won), and consolidated
// trick/battle cards on the table.

import type { Card, FilteredZoneState, Player, PlayerId } from "@card-engine/shared";

// ─── Fan Geometry ──────────────────────────────────────────────────

export const DEFAULT_HAND_CARD_WIDTH = 74;
export const DEFAULT_HAND_CARD_HEIGHT = 104;
/** Minimum exposed horizontal strip per card so corner rank+suit stays readable. */
export const MIN_CARD_VISIBLE_SLICE = 24;
/** Natural spacing between consecutive cards when plenty of width exists. */
export const MAX_CARD_STEP = 68;

export interface FanCardTransform {
  readonly index: number;
  /** Horizontal offset from the fan center, in px. */
  readonly x: number;
  /** Vertical arc drop (positive pushes card lower at the edges), in px. */
  readonly y: number;
  /** Rotation in the Z plane (negative leans left, positive leans right), in deg. */
  readonly rotateDeg: number;
  readonly zIndex: number;
}

export interface FanLayout {
  readonly cards: readonly FanCardTransform[];
  /** Total span width of the fanned row, in px. */
  readonly spanWidth: number;
  /** Spacing between consecutive card centers, in px. */
  readonly step: number;
}

/**
 * Computes arched fan positions for `count` cards inside `containerWidth`.
 * Small hands (1–3 cards) stay wide and gentle; larger hands (up to 13 in
 * Hearts) overlap smoothly down to {@link MIN_CARD_VISIBLE_SLICE} while
 * curving into a natural ergonomic arc for thumb reach.
 */
export function computeFanLayout(
  count: number,
  containerWidth: number,
  cardWidth = DEFAULT_HAND_CARD_WIDTH,
): FanLayout {
  if (count <= 0) {
    return { cards: [], spanWidth: 0, step: 0 };
  }
  if (count === 1) {
    return {
      cards: [{ index: 0, x: 0, y: 0, rotateDeg: 0, zIndex: 1 }],
      spanWidth: cardWidth,
      step: cardWidth,
    };
  }

  const usableWidth = Math.max(containerWidth - 24, cardWidth);
  const idealStep = Math.min(MAX_CARD_STEP, cardWidth - 6);
  const fittedStep = (usableWidth - cardWidth) / (count - 1);
  const step = Math.max(MIN_CARD_VISIBLE_SLICE, Math.min(idealStep, fittedStep));

  const halfSpan = ((count - 1) * step) / 2;
  // Cap total arc sweep so 2 cards lean gently and 13 cards form a classic fan
  const maxHalfAngle = Math.min(22, Math.max(4, (count - 1) * 2.4));
  const maxArcDrop = Math.min(24, Math.max(3, (count - 1) * 2.2));

  const cards: FanCardTransform[] = [];
  for (let i = 0; i < count; i++) {
    // Normalized position in [-1, 1]
    const t = (i / (count - 1)) * 2 - 1;
    const x = i * step - halfSpan;
    const y = t * t * maxArcDrop;
    const rotateDeg = t * maxHalfAngle;
    cards.push({ index: i, x, y, rotateDeg, zIndex: i + 1 });
  }

  return {
    cards,
    spanWidth: (count - 1) * step + cardWidth,
    step,
  };
}

// ─── Drag / Flick-to-Play Gesture Thresholds ───────────────────────

/**
 * Pointer travel (px) before a press on a card counts as a drag rather than a
 * tap. Below it the press stays a tap: no pointer capture, so the browser still
 * delivers the click to the card itself.
 */
export const DRAG_SLOP_PX = 8;
/** Upward drag distance (px) that commits a card play on release. */
export const DRAG_PLAY_DISTANCE_PX = 68;
/** Minimum upward travel (px) required even for a fast flick. */
export const FLICK_MIN_DISTANCE_PX = 34;
/** Upward velocity threshold (px/ms, negative is upward) for a quick flick. */
export const FLICK_VELOCITY_PX_PER_MS = -0.45;

/** True once a press has travelled far enough from where it started to be a drag. */
export function isPastDragSlop(deltaX: number, deltaY: number): boolean {
  return Math.hypot(deltaX, deltaY) > DRAG_SLOP_PX;
}

/** True when a drag/flick gesture crossed the play commitment threshold. */
export function isDragToPlayTriggered(deltaY: number, velocityY: number): boolean {
  if (deltaY <= -DRAG_PLAY_DISTANCE_PX) return true;
  return deltaY <= -FLICK_MIN_DISTANCE_PX && velocityY <= FLICK_VELOCITY_PX_PER_MS;
}

/** Normalized 0..1 progress toward committing a drag-to-play upward throw. */
export function dragPlayProgress(deltaY: number): number {
  if (deltaY >= 0) return 0;
  return Math.min(1, Math.abs(deltaY) / DRAG_PLAY_DISTANCE_PX);
}

// ─── Zone Classification for Tactile Phone Layout ──────────────────

/**
 * True when a zone contains multiple hidden cards (all null placeholders),
 * such as War's `deck:i` / `won:i` or Hearts' `won:i`. Rendering these as
 * a single 3D card stack avoids dumping 26 face-down boxes onto the phone.
 */
export function isHiddenStackZone(zone: FilteredZoneState): boolean {
  return zone.cardCount > 1 && zone.cards.every((c) => c === null);
}

/** True when a zone holds Go Fish completed books (`books` or `books:N`). */
export function isBooksZone(zoneName: string): boolean {
  return /^books(:\d+)?$/.test(zoneName);
}

/** Per-player public table card (e.g., Hearts `trick:i` or War `battle:i`). */
export interface TableClashCard {
  readonly zoneName: string;
  readonly baseName: string;
  readonly playerId: PlayerId;
  readonly playerName: string;
  readonly isMine: boolean;
  readonly card: Card;
}

const CLASH_ZONE_BASES: ReadonlySet<string> = new Set(["trick", "battle"]);

/**
 * Consolidates per-player clash zones (`trick:0..3` in Hearts, `battle:0..1`
 * in War) into a single ordered list so the phone shows one cohesive center
 * arena instead of four disconnected rows.
 */
export function extractTableClashCards(
  zones: Readonly<Record<string, FilteredZoneState>>,
  players: readonly Player[],
  myPlayerId: PlayerId,
): {
  readonly title: string | null;
  readonly cards: readonly TableClashCard[];
  readonly consumedZoneNames: ReadonlySet<string>;
} {
  const cards: TableClashCard[] = [];
  const consumedZoneNames = new Set<string>();
  let detectedBase: string | null = null;

  for (const [zoneName, zone] of Object.entries(zones)) {
    const match = zoneName.match(/^([a-z_]+):(\d+)$/);
    if (!match) continue;
    const baseName = match[1]!;
    const playerIndex = Number(match[2]);
    if (!CLASH_ZONE_BASES.has(baseName)) continue;

    consumedZoneNames.add(zoneName);
    detectedBase = baseName;

    const owner = players[playerIndex];
    if (!owner) continue;
    for (const c of zone.cards) {
      if (!c) continue;
      cards.push({
        zoneName,
        baseName,
        playerId: owner.id,
        playerName: owner.name,
        isMine: owner.id === myPlayerId,
        card: c,
      });
    }
  }

  const title =
    detectedBase === "trick" ? "Current Trick" : detectedBase === "battle" ? "Battle Arena" : null;

  return { title, cards, consumedZoneNames };
}
