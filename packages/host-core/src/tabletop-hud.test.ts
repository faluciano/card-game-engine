import { describe, it, expect } from "vitest";
import type { Card, CardInstanceId, Player, PlayerId } from "@card-engine/shared";
import {
  computeBlackjackTotal,
  courtEmblem,
  getGameHudBadges,
  groupCardsIntoBooks,
  isBlackjackTable,
  isCourtRank,
} from "./tabletop-hud";

function card(id: string, suit: string, rank: string, faceUp = true): Card {
  return { id: id as CardInstanceId, suit, rank, faceUp };
}

function player(id: string, name: string): Player {
  return { id: id as PlayerId, name, role: "player", connected: true };
}

// ─── Card craft metadata ───────────────────────────────────────────

describe("card craft helpers", () => {
  it("identifies court ranks and emblems", () => {
    expect(isCourtRank("J")).toBe(true);
    expect(isCourtRank("Q")).toBe(true);
    expect(isCourtRank("K")).toBe(true);
    expect(isCourtRank("A")).toBe(false);
    expect(isCourtRank("10")).toBe(false);

    expect(courtEmblem("K")).toBe("♚");
    expect(courtEmblem("Q")).toBe("♛");
    expect(courtEmblem("J")).toBe("⚜");
    expect(courtEmblem("A")).toBe("✦");
    expect(courtEmblem("7")).toBeNull();
  });
});

// ─── Blackjack totals ──────────────────────────────────────────────

describe("computeBlackjackTotal", () => {
  it("returns null for empty or all-hidden hands", () => {
    expect(computeBlackjackTotal([])).toBeNull();
    expect(computeBlackjackTotal([null, card("c1", "spades", "K", false)])).toBeNull();
  });

  it("detects a natural 2-card blackjack", () => {
    const result = computeBlackjackTotal([card("c1", "spades", "A"), card("c2", "hearts", "K")]);
    expect(result).toMatchObject({
      total: 21,
      soft: true,
      isBlackjack: true,
      isBust: false,
      label: "21 ★",
    });
  });

  it("formats soft hands as low / high", () => {
    const result = computeBlackjackTotal([card("c1", "spades", "A"), card("c2", "hearts", "6")]);
    expect(result).toMatchObject({
      total: 17,
      soft: true,
      isBlackjack: false,
      isBust: false,
      label: "7 / 17",
    });
  });

  it("converts multiple aces cleanly without false busting", () => {
    const result = computeBlackjackTotal([
      card("c1", "spades", "A"),
      card("c2", "hearts", "A"),
      card("c3", "clubs", "9"),
    ]);
    expect(result).toMatchObject({
      total: 21,
      soft: true,
      isBlackjack: false,
      isBust: false,
      label: "21",
    });
  });

  it("flags busts over 21", () => {
    const result = computeBlackjackTotal([
      card("c1", "spades", "K"),
      card("c2", "hearts", "Q"),
      card("c3", "clubs", "4"),
    ]);
    expect(result).toMatchObject({
      total: 24,
      isBust: true,
      label: "BUST · 24",
    });
  });

  it("appends + when a dealer hole card is hidden", () => {
    const result = computeBlackjackTotal([
      card("c1", "spades", "10", true),
      card("c2", "hearts", "A", false),
    ]);
    expect(result).toMatchObject({
      total: 10,
      hasHiddenCards: true,
      label: "10+",
    });
  });

  it("detects blackjack tables by dealer_hand presence", () => {
    expect(isBlackjackTable(["draw_pile", "dealer_hand", "hand:0"])).toBe(true);
    expect(isBlackjackTable(["draw_pile", "discard", "hand:0"])).toBe(false);
  });
});

// ─── Game HUD badges ───────────────────────────────────────────────

describe("getGameHudBadges", () => {
  const players = [player("p1", "Alice"), player("p2", "Bob")];

  it("builds Hearts status badges", () => {
    const locked = getGameHudBadges({
      variables: { hearts_broken: 0, tricks_played: 2 },
      stringVariables: {},
      zoneCounts: {},
      players,
    });
    expect(locked.map((b) => [b.id, b.label, b.tone])).toEqual([
      ["hearts_broken", "♥ Hearts Locked", "neutral"],
      ["tricks_played", "Trick 3 / 13", "info"],
    ]);

    const broken = getGameHudBadges({
      variables: { hearts_broken: 1, tricks_played: 13 },
      stringVariables: {},
      zoneCounts: {},
      players,
    });
    expect(broken[0]).toMatchObject({ label: "♥ Hearts Broken", tone: "danger" });
    expect(broken[1]).toMatchObject({ label: "Trick 13 / 13" });
  });

  it("builds War pot & battle badges", () => {
    const badges = getGameHudBadges({
      variables: { battles: 12, wars: 2 },
      stringVariables: {},
      zoneCounts: { pot: 8 },
      players,
    });
    expect(badges).toEqual([
      { id: "war_pot", label: "⚔ WAR! Pot: 8", tone: "gold", pulse: true },
      { id: "war_battles", label: "Battle #12 · 2 Wars", tone: "neutral" },
    ]);
  });

  it("builds Go Fish books and catch/ask badges", () => {
    const asking = getGameHudBadges({
      variables: { target: 1, last_catch: 0 },
      stringVariables: { asked_rank: "7" },
      zoneCounts: { "books:0": 8, "books:1": 4 },
      players,
    });
    expect(asking.map((b) => b.label)).toEqual(["Books 3 / 13", "Asking Bob for 7s"]);

    const caught = getGameHudBadges({
      variables: { target: -1, last_catch: 2 },
      stringVariables: { asked_rank: "" },
      zoneCounts: { "books:0": 4 },
      players,
    });
    expect(caught.map((b) => b.label)).toEqual(["Books 1 / 13", "Caught 2 cards!"]);
  });
});

// ─── Book grouping ─────────────────────────────────────────────────

describe("groupCardsIntoBooks", () => {
  it("groups visible cards by rank while skipping hidden nulls", () => {
    const books = groupCardsIntoBooks([
      card("c1", "hearts", "7"),
      card("c2", "spades", "7"),
      null,
      card("c3", "clubs", "K"),
      card("c4", "diamonds", "7"),
      card("c5", "clubs", "7"),
    ]);
    expect(books.map((b) => [b.rank, b.cards.length])).toEqual([
      ["7", 4],
      ["K", 1],
    ]);
  });
});
