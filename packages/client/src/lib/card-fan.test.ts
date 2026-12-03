import { describe, it, expect } from "vitest";
import type {
  Card,
  CardInstanceId,
  FilteredZoneState,
  Player,
  PlayerId,
} from "@card-engine/shared";
import {
  DRAG_PLAY_DISTANCE_PX,
  DRAG_SLOP_PX,
  MIN_CARD_VISIBLE_SLICE,
  computeFanLayout,
  dragPlayProgress,
  extractTableClashCards,
  isBooksZone,
  isDragToPlayTriggered,
  isHiddenStackZone,
  isPastDragSlop,
} from "./card-fan.js";

function card(id: string, rank = "A", suit = "spades"): Card {
  return { id: id as CardInstanceId, rank, suit, faceUp: true };
}

function zone(name: string, cards: readonly (Card | null)[]): FilteredZoneState {
  return { name, cards, cardCount: cards.length };
}

function player(id: string, name: string): Player {
  return { id: id as PlayerId, name, role: "player", connected: true };
}

describe("isPastDragSlop", () => {
  it("treats a press that stays within the slop as a tap", () => {
    expect(isPastDragSlop(0, 0)).toBe(false);
    expect(isPastDragSlop(DRAG_SLOP_PX, 0)).toBe(false);
    expect(isPastDragSlop(-5, 6)).toBe(false);
  });

  it("treats travel beyond the slop in any direction as a drag", () => {
    expect(isPastDragSlop(0, -(DRAG_SLOP_PX + 1))).toBe(true);
    expect(isPastDragSlop(DRAG_SLOP_PX + 1, 0)).toBe(true);
    expect(isPastDragSlop(6, 6)).toBe(true);
  });
});

describe("computeFanLayout", () => {
  it("handles empty and single-card hands", () => {
    expect(computeFanLayout(0, 360)).toEqual({ cards: [], spanWidth: 0, step: 0 });
    const single = computeFanLayout(1, 360);
    expect(single.cards).toEqual([{ index: 0, x: 0, y: 0, rotateDeg: 0, zIndex: 1 }]);
  });

  it("produces symmetric arc angles and centered x offsets", () => {
    const layout = computeFanLayout(5, 360);
    expect(layout.cards).toHaveLength(5);
    expect(layout.cards[2]!.x).toBeCloseTo(0);
    expect(layout.cards[2]!.y).toBeCloseTo(0);
    expect(layout.cards[2]!.rotateDeg).toBeCloseTo(0);
    expect(layout.cards[0]!.rotateDeg).toBeCloseTo(-layout.cards[4]!.rotateDeg);
    expect(layout.cards[0]!.y).toBeGreaterThan(layout.cards[2]!.y);
  });

  it("clamps step to MIN_CARD_VISIBLE_SLICE for 13-card hands on narrow phones", () => {
    const layout = computeFanLayout(13, 320);
    expect(layout.step).toBeGreaterThanOrEqual(MIN_CARD_VISIBLE_SLICE);
    expect(layout.cards.map((c) => c.zIndex)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
});

describe("drag-to-play gesture thresholds", () => {
  it("triggers on sufficient upward drag distance", () => {
    expect(isDragToPlayTriggered(-DRAG_PLAY_DISTANCE_PX, 0)).toBe(true);
    expect(isDragToPlayTriggered(-DRAG_PLAY_DISTANCE_PX + 10, 0)).toBe(false);
    expect(isDragToPlayTriggered(50, -2)).toBe(false);
  });

  it("triggers on fast upward flick past minimum distance", () => {
    expect(isDragToPlayTriggered(-40, -0.6)).toBe(true);
    expect(isDragToPlayTriggered(-20, -1.0)).toBe(false);
  });

  it("computes clamped progress in [0, 1]", () => {
    expect(dragPlayProgress(20)).toBe(0);
    expect(dragPlayProgress(-DRAG_PLAY_DISTANCE_PX / 2)).toBeCloseTo(0.5);
    expect(dragPlayProgress(-DRAG_PLAY_DISTANCE_PX * 3)).toBe(1);
  });
});

describe("zone helpers", () => {
  it("detects multi-card hidden piles", () => {
    expect(isHiddenStackZone(zone("deck:0", [null, null, null]))).toBe(true);
    expect(isHiddenStackZone(zone("deck:0", [null]))).toBe(false);
    expect(isHiddenStackZone(zone("hand:0", [card("c1"), null]))).toBe(false);
  });

  it("detects books zones", () => {
    expect(isBooksZone("books:0")).toBe(true);
    expect(isBooksZone("books")).toBe(true);
    expect(isBooksZone("hand:0")).toBe(false);
  });

  it("consolidates trick and battle zones into one table clash strip", () => {
    const players = [player("p1", "Alice"), player("p2", "Bob")];
    const result = extractTableClashCards(
      {
        "trick:0": zone("trick:0", [card("c1", "Q", "spades")]),
        "trick:1": zone("trick:1", [card("c2", "A", "hearts")]),
        "hand:0": zone("hand:0", [card("c3", "2", "clubs")]),
      },
      players,
      "p1" as PlayerId,
    );
    expect(result.title).toBe("Current Trick");
    expect(result.consumedZoneNames.has("trick:0")).toBe(true);
    expect(result.consumedZoneNames.has("trick:1")).toBe(true);
    expect(result.consumedZoneNames.has("hand:0")).toBe(false);
    expect(result.cards).toHaveLength(2);
    expect(result.cards[0]).toMatchObject({ playerName: "Alice", isMine: true });
    expect(result.cards[1]).toMatchObject({ playerName: "Bob", isMine: false });
  });
});
