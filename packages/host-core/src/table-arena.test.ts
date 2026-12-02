import { describe, it, expect } from "vitest";
import type {
  Card,
  CardGameState,
  CardInstanceId,
  Player,
  PlayerId,
  ZoneState,
} from "@card-engine/shared";
import { extractArenaClash, filterSeatZones, seatSpotlightTarget } from "./table-arena";
import type { PlayerSectionModel, ZoneViewModel } from "./use-game-table-model";

function card(id: string, rank: string, suit = "spades", faceUp = true): Card {
  return { id: id as CardInstanceId, rank, suit, faceUp };
}

function zoneView(name: string, cards: readonly Card[]): ZoneViewModel {
  const zone: ZoneState = {
    definition: { name, visibility: { kind: "public" }, owners: ["player"] },
    cards,
  };
  return { name, zone, revealed: true };
}

function section(
  index: number,
  name: string,
  views: readonly ZoneViewModel[],
  isCurrentTurn = false,
): PlayerSectionModel {
  const player: Player = {
    id: `p${index}` as PlayerId,
    name,
    role: "player",
    connected: true,
  };
  return {
    player,
    index,
    zones: views.map((v) => [v.name, v.zone] as const),
    zoneViews: views,
    isCurrentTurn,
    score: null,
    initial: name.charAt(0).toUpperCase(),
  };
}

const mockEngine = {
  ruleset: {
    deck: {
      preset: "standard_52",
      copies: 1,
      cardValues: { "2": 2, "10": 10, K: 13, A: 14 },
    },
  },
} as unknown as CardGameState;

describe("extractArenaClash", () => {
  it("returns null when no trick or battle zones exist", () => {
    const sections = [section(0, "Alice", [zoneView("hand:0", [card("c1", "A")])])];
    expect(extractArenaClash(mockEngine, sections)).toBeNull();
  });

  it("extracts Hearts trick cards and strips them from player seats", () => {
    const trick0 = zoneView("trick:0", [card("c1", "Q", "spades")]);
    const hand0 = zoneView("hand:0", [card("c2", "2", "clubs", false)]);
    const trick1 = zoneView("trick:1", [card("c3", "A", "hearts")]);

    const sections = [section(0, "Alice", [hand0, trick0], true), section(1, "Bob", [trick1])];

    const clash = extractArenaClash(mockEngine, sections);
    expect(clash).not.toBeNull();
    expect(clash!.kind).toBe("trick");
    expect(clash!.title).toBe("CURRENT TRICK");
    expect(clash!.cards.map((c) => [c.playerName, c.card.rank])).toEqual([
      ["Alice", "Q"],
      ["Bob", "A"],
    ]);
    expect(filterSeatZones(sections[0]!.zoneViews, clash).map((z) => z.name)).toEqual(["hand:0"]);
  });

  it("highlights the strictly higher card in a War battle duel", () => {
    const sections = [
      section(0, "Alice", [zoneView("battle:0", [card("c1", "10")])]),
      section(1, "Bob", [zoneView("battle:1", [card("c2", "A")])]),
    ];

    const clash = extractArenaClash(mockEngine, sections);
    expect(clash!.kind).toBe("battle");
    expect(clash!.cards.map((c) => c.isLeading)).toEqual([false, true]);
  });

  it("marks neither card leading on a War tie", () => {
    const sections = [
      section(0, "Alice", [zoneView("battle:0", [card("c1", "K", "hearts")])]),
      section(1, "Bob", [zoneView("battle:1", [card("c2", "K", "spades")])]),
    ];

    const clash = extractArenaClash(mockEngine, sections);
    expect(clash!.cards.map((c) => c.isLeading)).toEqual([false, false]);
  });
});

describe("seatSpotlightTarget", () => {
  it("falls back to center for invalid indices", () => {
    expect(seatSpotlightTarget("circle", 0, 0)).toEqual({ x: 0.5, y: 0.45 });
    expect(seatSpotlightTarget("circle", 2, 5)).toEqual({ x: 0.5, y: 0.45 });
  });

  it("places linear 2-player seats on opposite sides", () => {
    const left = seatSpotlightTarget("linear", 2, 0);
    const right = seatSpotlightTarget("linear", 2, 1);
    expect(left.x).toBeLessThan(0.5);
    expect(right.x).toBeGreaterThan(0.5);
  });

  it("spreads semicircle and multi-row seats within [0, 1]", () => {
    for (let i = 0; i < 6; i++) {
      const p = seatSpotlightTarget("semicircle", 6, i);
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(1);
      expect(p.y).toBeGreaterThan(0.5);
      expect(p.y).toBeLessThan(1);
    }
    const row2 = seatSpotlightTarget("circle", 6, 5);
    expect(row2.y).toBeGreaterThan(0.75);
  });
});
