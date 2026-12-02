// ─── Integration Test — Crazy Eights Opening Card ──────────────────
// Loads rulesets/crazy-eights.cardgame.json from disk. When the card
// flipped to start the discard pile is an 8, nobody played it, so nobody
// is asked to pick a suit: play follows the 8 like any other top card.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInitialState, createReducer } from "./interpreter";
import { loadRuleset } from "../schema/index";
import { getPlayableCardIndices, getValidActions } from "./action-validator";
import type { GameSessionId, Player, PlayerId } from "../types/index";

// ─── Fixture Setup ─────────────────────────────────────────────────

const RULESET_PATH = resolve(
  import.meta.dirname ?? __dirname,
  "../../../../rulesets/crazy-eights.cardgame.json",
);

/** A seed whose opening discard is an 8. */
const OPENING_EIGHT_SEED = 139;

const PLAYERS: readonly Player[] = [
  { id: "p1" as PlayerId, name: "Alice", role: "player", connected: true },
  { id: "p2" as PlayerId, name: "Bob", role: "player", connected: true },
];

function startGame(seed: number) {
  const ruleset = loadRuleset(JSON.parse(readFileSync(RULESET_PATH, "utf-8")));
  const reducer = createReducer(ruleset);
  const initial = createInitialState(ruleset, "c8" as GameSessionId, [...PLAYERS], seed);
  return { state: reducer(initial, { kind: "start_game" }), reducer };
}

// ─── Tests ─────────────────────────────────────────────────────────

describe("Crazy Eights opening card", () => {
  it("does not ask for a suit after an opening 8 nobody played", () => {
    const { state, reducer } = startGame(OPENING_EIGHT_SEED);
    expect(state.zones.discard!.cards[0]!.rank).toBe("8");
    expect(state.currentPhase).toBe("player_turns");

    // The first player's move: draw if they cannot follow, else play a
    // card that is not an 8. Neither should open the suit choice.
    const actor = state.players[state.currentPlayerIndex]!;
    const hand = state.zones[`hand:${state.currentPlayerIndex}`]!.cards;
    const canDraw = getValidActions(state, actor.id).some(
      (a) => a.actionName === "draw" && a.enabled,
    );
    const playable = getPlayableCardIndices(state, state.ruleset, state.currentPlayerIndex)
      .map((i) => hand[i]!)
      .find((card) => card.rank !== "8");
    if (!canDraw && !playable) throw new Error("seed gives the first player no non-8 move");

    const next = canDraw
      ? reducer(state, { kind: "declare", playerId: actor.id, declaration: "draw" })
      : reducer(state, {
          kind: "play_card",
          playerId: actor.id,
          cardId: playable!.id,
          fromZone: `hand:${state.currentPlayerIndex}`,
          toZone: "discard",
        });

    expect(next.version).toBeGreaterThan(state.version);
    expect(next.currentPhase).toBe("player_turns");
    expect(next.stringVariables.active_suit).toBe("");
  });

  it("asks the player who plays an 8 to choose a suit", () => {
    // The first seed that deals someone an 8.
    const holdsEight = (s: ReturnType<typeof startGame>["state"]) =>
      s.players.findIndex((_, i) => s.zones[`hand:${i}`]!.cards.some((c) => c.rank === "8"));
    const seed = Array.from({ length: 50 }, (_, i) => i + 1).find(
      (n) => holdsEight(startGame(n).state) !== -1,
    );
    if (seed === undefined) throw new Error("no seed in range deals an 8");
    const { state, reducer } = startGame(seed);
    const seat = holdsEight(state);
    const eight = state.zones[`hand:${seat}`]!.cards.find((c) => c.rank === "8")!;
    const atSeat = { ...state, currentPlayerIndex: seat };

    const next = reducer(atSeat, {
      kind: "play_card",
      playerId: state.players[seat]!.id,
      cardId: eight.id,
      fromZone: `hand:${seat}`,
      toZone: "discard",
    });

    expect(next.currentPhase).toBe("choose_suit");
    expect(next.currentPlayerIndex).toBe(seat);
  });
});

describe("Crazy Eights draw hint", () => {
  it("explains why Draw is disabled while the player can play", () => {
    const { state } = startGame(42);
    const actor = state.players[state.currentPlayerIndex]!;
    const draw = getValidActions(state, actor.id).find((a) => a.actionName === "draw");

    expect(draw?.disabledHint).toBe("You can only draw when you have no card to play.");
  });
});
