// ─── Zone `maxCards` Enforcement ───────────────────────────────────
// Verifies that `ZoneConfig.maxCards` is enforced across action validation,
// UI availability (`getValidActions` / `getPlayableCardIndices`), and all
// card-moving effects while conserving total card count.

import { describe, it, expect, beforeEach } from "vitest";
import type {
  CardGameRuleset,
  CardGameState,
  GameSessionId,
  PhaseDefinition,
  Player,
  PlayerId,
  ZoneConfig,
} from "../types/index";
import { createEngine, createInitialState } from "./interpreter";
import { getPlayableCardIndices, getValidActions } from "./action-validator";
import { clearBuiltins } from "./expression-evaluator";
import { registerAllBuiltins } from "./builtins";

// ─── Helpers ───────────────────────────────────────────────────────

function pid(id: string): PlayerId {
  return id as PlayerId;
}

function sid(id: string): GameSessionId {
  return id as GameSessionId;
}

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: pid(`p${i}`),
    name: `Player ${i}`,
    role: "player",
    connected: true,
  }));
}

function totalCards(state: CardGameState): number {
  return Object.values(state.zones).reduce((sum, z) => sum + z.cards.length, 0);
}

function makeRuleset(
  zones: readonly ZoneConfig[],
  phases: readonly PhaseDefinition[],
): CardGameRuleset {
  return {
    meta: {
      name: "Max Cards Test",
      slug: "max-cards-test",
      version: "1.0.0",
      author: "test",
      players: { min: 1, max: 4 },
    },
    deck: { preset: "standard_52", copies: 1, cardValues: {} },
    zones,
    roles: [{ name: "player", isHuman: true, count: "per_player" }],
    phases,
    scoring: { method: "0", winCondition: "false" },
    ui: { layout: "semicircle", tableColor: "felt_green" },
  };
}

// ─── Tests ─────────────────────────────────────────────────────────

describe("Zone maxCards enforcement", () => {
  beforeEach(() => {
    clearBuiltins();
    registerAllBuiltins();
  });

  describe("play_card action & UI availability", () => {
    it("allows play_card below maxCards, then disables and rejects once full", () => {
      const ruleset = makeRuleset(
        [
          { name: "draw_pile", visibility: { kind: "hidden" }, owners: [] },
          { name: "hand", visibility: { kind: "owner_only" }, owners: ["player"] },
          { name: "trick", visibility: { kind: "public" }, owners: ["player"], maxCards: 1 },
        ],
        [
          {
            name: "deal",
            kind: "automatic",
            actions: [],
            transitions: [{ to: "play", when: "true" }],
            onEnter: ["deal(draw_pile, hand, 3)"],
          },
          {
            name: "play",
            kind: "turn_based",
            actions: [
              {
                name: "play_card",
                label: "Play Card",
                playTo: "trick",
                effect: [],
              },
            ],
            transitions: [],
          },
        ],
      );

      const engine = createEngine(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(2), 1);
      const startedRes = engine.apply(initial, { kind: "start_game" });
      expect(startedRes.kind).toBe("applied");
      if (startedRes.kind !== "applied") return;
      const started = startedRes.state;

      // Before playing: trick:0 has 0/1 cards → enabled and all 3 cards playable
      const beforeActions = getValidActions(started, pid("p0"), engine.phaseMachine);
      expect(beforeActions[0]?.enabled).toBe(true);
      expect(getPlayableCardIndices(started, ruleset, 0, engine.phaseMachine)).toEqual([0, 1, 2]);

      // First play succeeds
      const firstCard = started.zones["hand:0"]!.cards[0]!;
      const afterFirstRes = engine.apply(started, {
        kind: "play_card",
        playerId: pid("p0"),
        cardId: firstCard.id,
        fromZone: "hand:0",
        toZone: "trick:0",
      });
      expect(afterFirstRes.kind).toBe("applied");
      if (afterFirstRes.kind !== "applied") return;
      const afterFirst = afterFirstRes.state;
      expect(afterFirst.zones["trick:0"]?.cards).toHaveLength(1);
      expect(totalCards(afterFirst)).toBe(52);

      // Now trick:0 is at maxCards (1) → disabled, no playable cards, and play_card rejected
      const afterActions = getValidActions(afterFirst, pid("p0"), engine.phaseMachine);
      expect(afterActions[0]?.enabled).toBe(false);
      expect(getPlayableCardIndices(afterFirst, ruleset, 0, engine.phaseMachine)).toEqual([]);

      const secondCard = afterFirst.zones["hand:0"]!.cards[0]!;
      const secondRes = engine.apply(afterFirst, {
        kind: "play_card",
        playerId: pid("p0"),
        cardId: secondCard.id,
        fromZone: "hand:0",
        toZone: "trick:0",
      });
      expect(secondRes.kind).toBe("rejected");
      if (secondRes.kind === "rejected") {
        expect(secondRes.reason).toContain("full");
        expect(secondRes.reason).toContain("max 1 card");
      }
    });
  });

  describe("draw_card action", () => {
    it("rejects draw_card when count exceeds remaining capacity", () => {
      const ruleset = makeRuleset(
        [
          { name: "draw_pile", visibility: { kind: "hidden" }, owners: [] },
          { name: "hand", visibility: { kind: "owner_only" }, owners: ["player"], maxCards: 3 },
        ],
        [
          {
            name: "play",
            kind: "turn_based",
            actions: [],
            transitions: [],
          },
        ],
      );

      const engine = createEngine(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(1), 1);
      const started = engine.reduce(initial, { kind: "start_game" });

      // Draw 2 into empty hand (max 3) → succeeds
      const after2 = engine.apply(started, {
        kind: "draw_card",
        playerId: pid("p0"),
        fromZone: "draw_pile",
        toZone: "hand:0",
        count: 2,
      });
      expect(after2.kind).toBe("applied");
      if (after2.kind !== "applied") return;
      expect(after2.state.zones["hand:0"]?.cards).toHaveLength(2);

      // Draw 2 more (only 1 slot left) → rejected
      const overflow = engine.apply(after2.state, {
        kind: "draw_card",
        playerId: pid("p0"),
        fromZone: "draw_pile",
        toZone: "hand:0",
        count: 2,
      });
      expect(overflow.kind).toBe("rejected");
      if (overflow.kind === "rejected") {
        expect(overflow.reason).toContain("at most 1 more card(s)");
      }

      // Draw 1 (exact fit) → succeeds
      const exact = engine.apply(after2.state, {
        kind: "draw_card",
        playerId: pid("p0"),
        fromZone: "draw_pile",
        toZone: "hand:0",
        count: 1,
      });
      expect(exact.kind).toBe("applied");
      if (exact.kind === "applied") {
        expect(exact.state.zones["hand:0"]?.cards).toHaveLength(3);
        expect(totalCards(exact.state)).toBe(52);
      }
    });
  });

  describe("card-moving effects", () => {
    it("caps deal, draw, move_top, move_all, move_rank, and collect effects without losing cards", () => {
      const ruleset = makeRuleset(
        [
          { name: "draw_pile", visibility: { kind: "hidden" }, owners: [] },
          { name: "hand", visibility: { kind: "owner_only" }, owners: ["player"], maxCards: 3 },
          { name: "table", visibility: { kind: "public" }, owners: [], maxCards: 2 },
          { name: "bucket", visibility: { kind: "public" }, owners: [], maxCards: 2 },
          { name: "trick", visibility: { kind: "public" }, owners: ["player"] },
          { name: "won", visibility: { kind: "hidden" }, owners: [], maxCards: 3 },
        ],
        [
          {
            name: "setup",
            kind: "automatic",
            actions: [],
            transitions: [{ to: "play", when: "true" }],
            // Ask to deal 5 to each hand (maxCards 3) → each hand gets 3
            onEnter: ["deal(draw_pile, hand, 5)", "deal(draw_pile, trick, 2)"],
          },
          {
            name: "play",
            kind: "turn_based",
            actions: [
              {
                name: "try_draw",
                label: "Draw",
                effect: ["draw(draw_pile, current_player.hand, 2)"],
              },
              {
                name: "try_move_top",
                label: "Move Top",
                effect: ["move_top(draw_pile, table, 5)"],
              },
              {
                name: "try_move_all",
                label: "Move All",
                effect: ["move_all(draw_pile, bucket)"],
              },
              {
                name: "try_rotate_full",
                label: "Rotate Table",
                effect: ["move_top(table, table, 1)"],
              },
              {
                name: "try_collect_trick",
                label: "Collect Trick",
                effect: ['collect_trick("trick", won)'],
              },
            ],
            transitions: [],
          },
        ],
      );

      const engine = createEngine(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(2), 1);
      let state = engine.reduce(initial, { kind: "start_game" });

      // deal capped at 3 per hand
      expect(state.zones["hand:0"]?.cards).toHaveLength(3);
      expect(state.zones["hand:1"]?.cards).toHaveLength(3);
      expect(totalCards(state)).toBe(52);

      // draw into already-full hand is a no-op
      state = engine.reduce(state, {
        kind: "declare",
        playerId: pid("p0"),
        declaration: "try_draw",
      });
      expect(state.zones["hand:0"]?.cards).toHaveLength(3);
      expect(totalCards(state)).toBe(52);

      // move_top(draw_pile, table, 5) capped at table's maxCards (2)
      state = engine.reduce(state, {
        kind: "declare",
        playerId: pid("p0"),
        declaration: "try_move_top",
      });
      expect(state.zones.table?.cards).toHaveLength(2);
      expect(totalCards(state)).toBe(52);

      // Self-transfer on a full zone rotates cards without losing any
      const [firstBefore, secondBefore] = state.zones.table!.cards;
      state = engine.reduce(state, {
        kind: "declare",
        playerId: pid("p0"),
        declaration: "try_rotate_full",
      });
      expect(state.zones.table?.cards).toEqual([secondBefore, firstBefore]);
      expect(totalCards(state)).toBe(52);

      // move_all capped at bucket's maxCards (2), excess remains in draw_pile
      state = engine.reduce(state, {
        kind: "declare",
        playerId: pid("p0"),
        declaration: "try_move_all",
      });
      expect(state.zones.bucket?.cards).toHaveLength(2);
      expect(totalCards(state)).toBe(52);

      // collect_trick capped at won's maxCards (3) out of 4 trick cards (2 per player)
      state = engine.reduce(state, {
        kind: "declare",
        playerId: pid("p0"),
        declaration: "try_collect_trick",
      });
      expect(state.zones.won?.cards).toHaveLength(3);
      expect(state.zones["trick:0"]?.cards).toHaveLength(0);
      expect(state.zones["trick:1"]?.cards).toHaveLength(1);
      expect(totalCards(state)).toBe(52);
    });

    it("caps move_rank at target maxCards and leaves remaining matching cards in source", () => {
      const ruleset = makeRuleset(
        [
          { name: "draw_pile", visibility: { kind: "hidden" }, owners: [] },
          { name: "aces", visibility: { kind: "public" }, owners: [], maxCards: 2 },
        ],
        [
          {
            name: "collect_aces",
            kind: "automatic",
            actions: [],
            transitions: [{ to: "done", when: "true" }],
            onEnter: ['move_rank(draw_pile, aces, "A")'],
          },
          {
            name: "done",
            kind: "all_players",
            actions: [],
            transitions: [],
          },
        ],
      );

      const engine = createEngine(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(1), 1);
      const started = engine.reduce(initial, { kind: "start_game" });

      // Standard 52-card deck has 4 Aces; aces zone caps at 2, leaving 2 Aces in draw_pile
      expect(started.zones.aces?.cards).toHaveLength(2);
      expect(started.zones.aces?.cards.every((c) => c.rank === "A")).toBe(true);
      expect(started.zones.draw_pile?.cards.filter((c) => c.rank === "A")).toHaveLength(2);
      expect(totalCards(started)).toBe(52);
    });
  });
});
