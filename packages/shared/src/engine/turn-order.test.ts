// ─── Phase `turnOrder` ─────────────────────────────────────────────
// Verifies that a phase's `turnOrder` ("clockwise" | "counterclockwise" |
// "fixed") sets the initial `turnDirection` on entry, preserves direction
// when omitted, and blocks `reverse_turn_order()` in `"fixed"` phases.

import { describe, it, expect, beforeEach } from "vitest";
import type {
  CardGameRuleset,
  CardGameState,
  GameSessionId,
  PhaseDefinition,
  Player,
  PlayerId,
  VariableDefinition,
} from "../types/index";
import { createInitialState, createReducer } from "./interpreter";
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

function makeRuleset(
  phases: readonly PhaseDefinition[],
  variables?: Readonly<Record<string, VariableDefinition>>,
): CardGameRuleset {
  return {
    meta: {
      name: "Turn Order Test",
      slug: "turn-order-test",
      version: "1.0.0",
      author: "test",
      players: { min: 2, max: 4 },
    },
    deck: { preset: "standard_52", copies: 1, cardValues: {} },
    zones: [
      { name: "draw_pile", visibility: { kind: "hidden" }, owners: [] },
      { name: "hand", visibility: { kind: "owner_only" }, owners: ["player"] },
    ],
    roles: [{ name: "player", isHuman: true, count: "per_player" }],
    ...(variables ? { variables } : {}),
    phases,
    scoring: { method: "0", winCondition: "false" },
    ui: { layout: "semicircle", tableColor: "felt_green" },
  };
}

// ─── Tests ─────────────────────────────────────────────────────────

describe("Phase turnOrder", () => {
  beforeEach(() => {
    clearBuiltins();
    registerAllBuiltins();
  });

  describe("counterclockwise", () => {
    it("sets turnDirection to -1 when entering a counterclockwise phase and advances descending", () => {
      const ruleset = makeRuleset([
        {
          name: "deal",
          kind: "automatic",
          actions: [],
          transitions: [{ to: "play", when: "true" }],
          onEnter: ["deal(draw_pile, hand, 1)"],
        },
        {
          name: "play",
          kind: "turn_based",
          turnOrder: "counterclockwise",
          actions: [
            { name: "pass", label: "Pass", effect: ["end_turn()"] },
            { name: "reverse", label: "Reverse", effect: ["reverse_turn_order()", "end_turn()"] },
          ],
          transitions: [],
        },
      ]);

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(3), 1);
      const started = reducer(initial, { kind: "start_game" });

      expect(started.currentPhase).toBe("play");
      expect(started.turnDirection).toBe(-1);
      expect(started.currentPlayerIndex).toBe(0);

      // Player 0 → 2 → 1 → 0
      const after0 = reducer(started, {
        kind: "declare",
        playerId: pid("p0"),
        declaration: "pass",
      });
      expect(after0.currentPlayerIndex).toBe(2);

      const after2 = reducer(after0, { kind: "end_turn", playerId: pid("p2") });
      expect(after2.currentPlayerIndex).toBe(1);

      // reverse_turn_order() still works inside a counterclockwise phase (flips -1 → 1)
      const reversed = reducer(after2, {
        kind: "declare",
        playerId: pid("p1"),
        declaration: "reverse",
      });
      expect(reversed.turnDirection).toBe(1);
      expect(reversed.currentPlayerIndex).toBe(2);
    });

    it("initializes turnDirection to -1 when phases[0] is counterclockwise", () => {
      const ruleset = makeRuleset([
        {
          name: "play",
          kind: "turn_based",
          turnOrder: "counterclockwise",
          autoEndTurnCondition: "true",
          actions: [{ name: "act", label: "Act", effect: [] }],
          transitions: [],
        },
      ]);

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(3), 1);
      expect(initial.turnDirection).toBe(-1);

      const started = reducer(initial, { kind: "start_game" });
      expect(started.turnDirection).toBe(-1);

      // autoEndTurnCondition advances counterclockwise: 0 → 2
      const afterAct = reducer(started, {
        kind: "declare",
        playerId: pid("p0"),
        declaration: "act",
      });
      expect(afterAct.currentPlayerIndex).toBe(2);
    });

    it("applies turnOrder before onEnter runs so onEnter observes the new direction", () => {
      const ruleset = makeRuleset(
        [
          {
            name: "play",
            kind: "turn_based",
            turnOrder: "counterclockwise",
            actions: [],
            transitions: [],
            onEnter: ['set_var("seen_dir", turn_direction())'],
          },
        ],
        { seen_dir: { type: "number", initial: 0 } },
      );

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(2), 1);
      const started = reducer(initial, { kind: "start_game" });

      expect(started.variables.seen_dir).toBe(-1);
    });
  });

  describe("clockwise", () => {
    it("resets turnDirection to 1 when transitioning from a counterclockwise phase into a clockwise phase", () => {
      const ruleset = makeRuleset([
        {
          name: "ccw",
          kind: "turn_based",
          turnOrder: "counterclockwise",
          actions: [{ name: "next", label: "Next", effect: ["end_turn()"] }],
          transitions: [{ to: "cw", when: "all_players_done" }],
        },
        {
          name: "cw",
          kind: "turn_based",
          turnOrder: "clockwise",
          actions: [{ name: "pass", label: "Pass", effect: ["end_turn()"] }],
          transitions: [],
        },
      ]);

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(2), 1);
      let state = reducer(initial, { kind: "start_game" });
      expect(state.turnDirection).toBe(-1);

      state = reducer(state, { kind: "declare", playerId: pid("p0"), declaration: "next" });
      state = reducer(state, { kind: "declare", playerId: pid("p1"), declaration: "next" });

      expect(state.currentPhase).toBe("cw");
      expect(state.turnDirection).toBe(1);
    });
  });

  describe("fixed", () => {
    it("resets turnDirection to 1 on entry, ignores reverse_turn_order(), and always advances ascending", () => {
      const ruleset = makeRuleset([
        {
          name: "ccw",
          kind: "turn_based",
          turnOrder: "counterclockwise",
          actions: [{ name: "done", label: "Done", effect: ["end_turn()"] }],
          transitions: [{ to: "fixed_phase", when: "all_players_done" }],
        },
        {
          name: "fixed_phase",
          kind: "turn_based",
          turnOrder: "fixed",
          actions: [
            { name: "reverse", label: "Reverse", effect: ["reverse_turn_order()", "end_turn()"] },
            { name: "skip", label: "Skip", effect: ["skip_next_player()", "end_turn()"] },
          ],
          transitions: [],
        },
      ]);

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(3), 1);
      let state = reducer(initial, { kind: "start_game" });
      expect(state.turnDirection).toBe(-1);

      // Finish ccw phase (3 players: 0 → 2 → 1 → 0)
      state = reducer(state, { kind: "declare", playerId: pid("p0"), declaration: "done" });
      state = reducer(state, { kind: "declare", playerId: pid("p2"), declaration: "done" });
      state = reducer(state, { kind: "declare", playerId: pid("p1"), declaration: "done" });

      expect(state.currentPhase).toBe("fixed_phase");
      expect(state.turnDirection).toBe(1);
      expect(state.currentPlayerIndex).toBe(0);

      // reverse_turn_order() is ignored; turn advances clockwise 0 → 1
      const afterReverse = reducer(state, {
        kind: "declare",
        playerId: pid("p0"),
        declaration: "reverse",
      });
      expect(afterReverse.turnDirection).toBe(1);
      expect(afterReverse.currentPlayerIndex).toBe(1);

      // Even if a state manually enters with turnDirection: -1, fixed order still steps ascending (1 → 2)
      const tampered: CardGameState = { ...afterReverse, turnDirection: -1 };
      const afterEnd = reducer(tampered, { kind: "end_turn", playerId: pid("p1") });
      expect(afterEnd.currentPlayerIndex).toBe(2);
    });
  });

  describe("omitted turnOrder", () => {
    it("preserves the current turnDirection across phases that omit turnOrder", () => {
      const ruleset = makeRuleset([
        {
          name: "phase_a",
          kind: "turn_based",
          actions: [
            { name: "reverse", label: "Reverse", effect: ["reverse_turn_order()", "end_turn()"] },
            { name: "pass", label: "Pass", effect: ["end_turn()"] },
          ],
          transitions: [{ to: "phase_b", when: "all_players_done" }],
        },
        {
          name: "phase_b",
          kind: "turn_based",
          actions: [{ name: "pass", label: "Pass", effect: ["end_turn()"] }],
          transitions: [],
        },
      ]);

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(2), 1);
      let state = reducer(initial, { kind: "start_game" });
      expect(state.turnDirection).toBe(1);

      state = reducer(state, { kind: "declare", playerId: pid("p0"), declaration: "reverse" });
      expect(state.turnDirection).toBe(-1);
      state = reducer(state, { kind: "declare", playerId: pid("p1"), declaration: "pass" });

      expect(state.currentPhase).toBe("phase_b");
      expect(state.turnDirection).toBe(-1);
    });
  });
});
