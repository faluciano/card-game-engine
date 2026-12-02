// ─── Phase Lifecycle Hooks (`onEnter` / `onExit`) ──────────────────
// Verifies that `onEnter` runs when entering any phase kind (automatic,
// turn_based, all_players) and `onExit` runs whenever a transition leaves
// any phase, before switching to and entering the next phase.

import { describe, it, expect, beforeEach } from "vitest";
import type {
  CardGameRuleset,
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
    id: pid(`player-${i}`),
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
      name: "Hooks Test",
      slug: "hooks-test",
      version: "1.0.0",
      author: "test",
      players: { min: 1, max: 4 },
    },
    deck: { preset: "standard_52", copies: 1, cardValues: {} },
    zones: [
      { name: "draw_pile", visibility: { kind: "hidden" }, owners: [] },
      { name: "hand", visibility: { kind: "owner_only" }, owners: ["player"] },
      { name: "discard", visibility: { kind: "public" }, owners: [] },
    ],
    roles: [{ name: "player", isHuman: true, count: "per_player" }],
    ...(variables ? { variables } : {}),
    phases,
    scoring: { method: "0", winCondition: "false" },
    ui: { layout: "semicircle", tableColor: "felt_green" },
  };
}

// ─── Tests ─────────────────────────────────────────────────────────

describe("Phase lifecycle hooks (onEnter / onExit)", () => {
  beforeEach(() => {
    clearBuiltins();
    registerAllBuiltins();
  });

  describe("onEnter on non-automatic phases", () => {
    it("runs onEnter when transitioning into a turn_based phase", () => {
      const ruleset = makeRuleset(
        [
          {
            name: "setup",
            kind: "automatic",
            actions: [],
            transitions: [{ to: "play", when: "true" }],
            onEnter: ['set_var("setup_ran", 1)'],
          },
          {
            name: "play",
            kind: "turn_based",
            actions: [{ name: "pass", label: "Pass", effect: ["end_turn()"] }],
            transitions: [],
            onEnter: ['set_var("play_entered", 1)', "deal(draw_pile, hand, 2)"],
          },
        ],
        {
          setup_ran: { type: "number", initial: 0 },
          play_entered: { type: "number", initial: 0 },
        },
      );

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(2), 1);
      const started = reducer(initial, { kind: "start_game" });

      expect(started.currentPhase).toBe("play");
      expect(started.variables.setup_ran).toBe(1);
      expect(started.variables.play_entered).toBe(1);
      expect(started.zones["hand:0"]?.cards).toHaveLength(2);
      expect(started.zones["hand:1"]?.cards).toHaveLength(2);
    });

    it("runs onEnter when the first phase is turn_based or all_players", () => {
      const ruleset = makeRuleset(
        [
          {
            name: "lobby_bet",
            kind: "all_players",
            actions: [{ name: "ready", label: "Ready", effect: ['set_var("ready", 1)'] }],
            transitions: [{ to: "end", when: 'get_var("ready") == 1' }],
            onEnter: ['inc_var("enters", 1)'],
          },
          {
            name: "end",
            kind: "automatic",
            actions: [],
            transitions: [],
            onEnter: ["end_game()"],
          },
        ],
        {
          ready: { type: "number", initial: 0 },
          enters: { type: "number", initial: 0 },
        },
      );

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(1), 1);

      // start_game enters phases[0]
      const started = reducer(initial, { kind: "start_game" });
      expect(started.currentPhase).toBe("lobby_bet");
      expect(started.variables.enters).toBe(1);

      // Mid-game reset_round re-enters phases[0] (variables reset to 0, then onEnter increments to 1)
      const reset = reducer(started, { kind: "reset_round" });
      expect(reset.currentPhase).toBe("lobby_bet");
      expect(reset.variables.enters).toBe(1);

      // Finish the game, then start a new game via reset_round
      const finished = reducer(reset, {
        kind: "declare",
        playerId: pid("player-0"),
        declaration: "ready",
      });
      expect(finished.status.kind).toBe("finished");

      const restarted = reducer(finished, { kind: "reset_round" });
      expect(restarted.status.kind).toBe("in_progress");
      expect(restarted.currentPhase).toBe("lobby_bet");
      expect(restarted.variables.enters).toBe(1);
    });

    it("does not evaluate transitions immediately on entering a turn_based phase", () => {
      const ruleset = makeRuleset(
        [
          {
            name: "play",
            kind: "turn_based",
            actions: [{ name: "pass", label: "Pass", effect: ["end_turn()"] }],
            transitions: [{ to: "done", when: "true" }],
            onEnter: ['set_var("entered", 1)'],
          },
          {
            name: "done",
            kind: "all_players",
            actions: [],
            transitions: [],
          },
        ],
        { entered: { type: "number", initial: 0 } },
      );

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(1), 1);
      const started = reducer(initial, { kind: "start_game" });

      expect(started.currentPhase).toBe("play");
      expect(started.variables.entered).toBe(1);
    });
  });

  describe("onExit on phase transitions", () => {
    it("runs onExit before onEnter in order across automatic and turn_based phases", () => {
      const ruleset = makeRuleset(
        [
          {
            name: "auto_a",
            kind: "automatic",
            actions: [],
            transitions: [{ to: "play_b", when: "true" }],
            onEnter: ['set_var("a_enter", get_var("step") + 1)', 'inc_var("step", 1)'],
            onExit: ['set_var("a_exit", get_var("step") + 1)', 'inc_var("step", 1)'],
          },
          {
            name: "play_b",
            kind: "turn_based",
            actions: [{ name: "pass", label: "Pass", effect: ["end_turn()"] }],
            transitions: [{ to: "done_c", when: "all_players_done" }],
            onEnter: ['set_var("b_enter", get_var("step") + 1)', 'inc_var("step", 1)'],
            onExit: [
              'set_var("b_exit", get_var("step") + 1)',
              'inc_var("step", 1)',
              // onExit runs before enterPhase resets turnsTakenThisPhase
              'set_var("b_exit_saw_all_done", if(all_players_done, 1, 0))',
            ],
          },
          {
            name: "done_c",
            kind: "all_players",
            actions: [],
            transitions: [],
            onEnter: [
              'set_var("c_enter", get_var("step") + 1)',
              'inc_var("step", 1)',
              // onEnter runs after enterPhase resets turnsTakenThisPhase
              'set_var("c_enter_saw_all_done", if(all_players_done, 1, 0))',
            ],
          },
        ],
        {
          step: { type: "number", initial: 0 },
          a_enter: { type: "number", initial: 0 },
          a_exit: { type: "number", initial: 0 },
          b_enter: { type: "number", initial: 0 },
          b_exit: { type: "number", initial: 0 },
          c_enter: { type: "number", initial: 0 },
          b_exit_saw_all_done: { type: "number", initial: -1 },
          c_enter_saw_all_done: { type: "number", initial: -1 },
        },
      );

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(1), 1);

      const started = reducer(initial, { kind: "start_game" });
      expect(started.currentPhase).toBe("play_b");
      expect(started.variables.a_enter).toBe(1);
      expect(started.variables.a_exit).toBe(2);
      expect(started.variables.b_enter).toBe(3);
      expect(started.variables.b_exit).toBe(0);

      const afterTurn = reducer(started, {
        kind: "declare",
        playerId: pid("player-0"),
        declaration: "pass",
      });
      expect(afterTurn.currentPhase).toBe("done_c");
      expect(afterTurn.variables.b_exit).toBe(4);
      expect(afterTurn.variables.c_enter).toBe(5);
      expect(afterTurn.variables.b_exit_saw_all_done).toBe(1);
      expect(afterTurn.variables.c_enter_saw_all_done).toBe(0);
    });

    it("runs onExit when leaving a phase via play_card, end_turn, or advance_phase", () => {
      const ruleset = makeRuleset(
        [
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
            actions: [
              {
                name: "play_card",
                label: "Play Card",
                effect: ["end_turn()"],
              },
            ],
            transitions: [{ to: "review", when: "all_players_done" }],
            onExit: ['inc_var("play_exits", 1)'],
          },
          {
            name: "review",
            kind: "all_players",
            actions: [],
            transitions: [{ to: "finish", when: "true" }],
            onExit: ['inc_var("review_exits", 1)'],
          },
          {
            name: "finish",
            kind: "all_players",
            actions: [],
            transitions: [],
            onEnter: ['inc_var("finish_enters", 1)'],
          },
        ],
        {
          play_exits: { type: "number", initial: 0 },
          review_exits: { type: "number", initial: 0 },
          finish_enters: { type: "number", initial: 0 },
        },
      );

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(2), 1);
      const started = reducer(initial, { kind: "start_game" });
      expect(started.currentPhase).toBe("play");

      // Player 0 plays a card — still in "play", so onExit has NOT fired
      const card0 = started.zones["hand:0"]!.cards[0]!;
      const afterP0 = reducer(started, {
        kind: "play_card",
        playerId: pid("player-0"),
        cardId: card0.id,
        fromZone: "hand:0",
        toZone: "discard",
      });
      expect(afterP0.currentPhase).toBe("play");
      expect(afterP0.variables.play_exits).toBe(0);

      // Player 1 ends turn — triggers transition play → review
      const afterP1 = reducer(afterP0, { kind: "end_turn", playerId: pid("player-1") });
      expect(afterP1.currentPhase).toBe("review");
      expect(afterP1.variables.play_exits).toBe(1);
      expect(afterP1.variables.review_exits).toBe(0);

      // advance_phase triggers transition review → finish
      const afterAdvance = reducer(afterP1, { kind: "advance_phase" });
      expect(afterAdvance.currentPhase).toBe("finish");
      expect(afterAdvance.variables.review_exits).toBe(1);
      expect(afterAdvance.variables.finish_enters).toBe(1);
    });

    it("runs onExit only once when a paced onStep phase finally transitions", () => {
      const ruleset = makeRuleset(
        [
          {
            name: "paced",
            kind: "automatic",
            actions: [],
            transitions: [{ to: "done", when: 'get_var("steps") >= 2' }],
            onEnter: ['set_var("steps", 0)'],
            onStep: ['inc_var("steps", 1)'],
            onExit: ['inc_var("exits", 1)'],
          },
          {
            name: "done",
            kind: "all_players",
            actions: [],
            transitions: [],
            onEnter: ['set_var("seen_exits", get_var("exits"))'],
          },
        ],
        {
          steps: { type: "number", initial: 0 },
          exits: { type: "number", initial: 0 },
          seen_exits: { type: "number", initial: 0 },
        },
      );

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(1), 1);
      const started = reducer(initial, { kind: "start_game" });
      expect(started.currentPhase).toBe("paced");
      expect(started.variables.exits).toBe(0);

      const step1 = reducer(started, { kind: "step_phase" });
      expect(step1.currentPhase).toBe("paced");
      expect(step1.variables.steps).toBe(1);
      expect(step1.variables.exits).toBe(0);

      const step2 = reducer(step1, { kind: "step_phase" });
      expect(step2.currentPhase).toBe("done");
      expect(step2.variables.steps).toBe(2);
      expect(step2.variables.exits).toBe(1);
      expect(step2.variables.seen_exits).toBe(1);
    });

    it("runs both onExit and onEnter on a self-transition", () => {
      const ruleset = makeRuleset(
        [
          {
            name: "loop",
            kind: "turn_based",
            actions: [{ name: "pass", label: "Pass", effect: ["end_turn()"] }],
            transitions: [{ to: "loop", when: "all_players_done" }],
            onEnter: ['inc_var("enters", 1)'],
            onExit: ['inc_var("exits", 1)'],
          },
        ],
        {
          enters: { type: "number", initial: 0 },
          exits: { type: "number", initial: 0 },
        },
      );

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(1), 1);
      const started = reducer(initial, { kind: "start_game" });
      expect(started.variables.enters).toBe(1);
      expect(started.variables.exits).toBe(0);

      const looped = reducer(started, {
        kind: "declare",
        playerId: pid("player-0"),
        declaration: "pass",
      });
      expect(looped.currentPhase).toBe("loop");
      expect(looped.turnsTakenThisPhase).toBe(0);
      expect(looped.variables.exits).toBe(1);
      expect(looped.variables.enters).toBe(2);
    });

    it("flushes effects inside while() loops in onExit and non-automatic onEnter", () => {
      const ruleset = makeRuleset([
        {
          name: "play",
          kind: "turn_based",
          actions: [{ name: "done", label: "Done", effect: ["end_turn()"] }],
          transitions: [{ to: "cleanup_done", when: "all_players_done" }],
          onEnter: ['while(card_count("hand:0") < 3, draw(draw_pile, "hand:0", 1))'],
          onExit: ['while(card_count("hand:0") > 0, move_top("hand:0", discard, 1))'],
        },
        {
          name: "cleanup_done",
          kind: "all_players",
          actions: [],
          transitions: [],
        },
      ]);

      const reducer = createReducer(ruleset);
      const initial = createInitialState(ruleset, sid("s"), makePlayers(1), 1);
      const started = reducer(initial, { kind: "start_game" });

      expect(started.currentPhase).toBe("play");
      expect(started.zones["hand:0"]?.cards).toHaveLength(3);

      const finished = reducer(started, {
        kind: "declare",
        playerId: pid("player-0"),
        declaration: "done",
      });
      expect(finished.currentPhase).toBe("cleanup_done");
      expect(finished.zones["hand:0"]?.cards).toHaveLength(0);
      expect(finished.zones.discard?.cards).toHaveLength(3);
    });
  });
});
