import { describe, it, expect } from "vitest";
import type { Card, CardInstanceId } from "@card-engine/shared";
import { diffCardTransitions, snapshotCardLocations } from "./card-transitions";

function card(id: string, faceUp = true): Card {
  return { id: id as CardInstanceId, suit: "hearts", rank: "A", faceUp };
}

describe("card transitions", () => {
  it("returns no transitions on the initial snapshot", () => {
    const next = snapshotCardLocations({ "hand:0": [card("a")] });
    expect(diffCardTransitions(new Map(), next)).toEqual([]);
  });

  it("detects dealt, moved, and flipped cards", () => {
    const prev = snapshotCardLocations({
      draw_pile: [card("c1", false)],
      "hand:0": [card("c2", true)],
      dealer_hand: [card("c3", false)],
    });

    const next = snapshotCardLocations({
      draw_pile: [],
      "hand:0": [card("c1", true), card("c4", true)],
      discard: [card("c2", true)],
      dealer_hand: [card("c3", true)],
    });

    const transitions = diffCardTransitions(prev, next);
    expect(transitions).toEqual([
      {
        cardId: "c1",
        kind: "moved",
        fromZone: "draw_pile",
        toZone: "hand:0",
        card: card("c1", true),
        revealed: true,
      },
      {
        cardId: "c4",
        kind: "dealt",
        fromZone: null,
        toZone: "hand:0",
        card: card("c4", true),
        revealed: true,
      },
      {
        cardId: "c2",
        kind: "moved",
        fromZone: "hand:0",
        toZone: "discard",
        card: card("c2", true),
        revealed: false,
      },
      {
        cardId: "c3",
        kind: "flipped",
        fromZone: "dealer_hand",
        toZone: "dealer_hand",
        card: card("c3", true),
        revealed: true,
      },
    ]);
  });

  it("ignores null placeholders and unchanged cards", () => {
    const prev = snapshotCardLocations({ "hand:0": [null, card("a", true)] });
    const next = snapshotCardLocations({ "hand:0": [card("a", true), null] });
    expect(diffCardTransitions(prev, next)).toEqual([]);
  });
});
