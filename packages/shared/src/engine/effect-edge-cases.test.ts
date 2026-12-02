// ─── Effect Edge Cases ─────────────────────────────────────────────
// Effect sequences the shipped rulesets do not hit today but a ruleset
// author can write: a zone moved into itself, and a round reset followed
// by more effects.

import { describe, it, expect } from "vitest";
import { createEngine, createInitialState } from "./interpreter";
import type {
  CardGameRuleset,
  CardGameState,
  GameSessionId,
  Player,
  PlayerId,
} from "../types/index";

// ─── Fixtures ──────────────────────────────────────────────────────

function makeRuleset(effects: Readonly<Record<string, readonly string[]>>): CardGameRuleset {
  return {
    meta: {
      name: "Edge Cases",
      slug: "edge-cases",
      version: "1.0.0",
      author: "test",
      players: { min: 2, max: 2 },
    },
    deck: { preset: "standard_52", copies: 1, cardValues: { A: { kind: "fixed", value: 1 } } },
    zones: [
      { name: "hand", visibility: { kind: "owner_only" }, owners: ["player"] },
      { name: "draw_pile", visibility: { kind: "hidden" }, owners: [] },
      { name: "discard", visibility: { kind: "public" }, owners: [] },
    ],
    roles: [{ name: "player", isHuman: true, count: "per_player" }],
    variables: {
      x: { type: "number", initial: 0 },
      y: { type: "number", initial: 0 },
    },
    phases: [
      {
        name: "play",
        kind: "turn_based",
        actions: Object.entries(effects).map(([name, effect]) => ({ name, label: name, effect })),
        transitions: [],
      },
    ],
    scoring: { method: "card_count(hand)", winCondition: "highest_wins" },
    ui: { layout: "semicircle", tableColor: "felt_green" },
  };
}

const PLAYERS: readonly Player[] = [
  { id: "p1" as PlayerId, name: "Alice", role: "player", connected: true },
  { id: "p2" as PlayerId, name: "Bob", role: "player", connected: true },
];

function start(effects: Readonly<Record<string, readonly string[]>>) {
  const engine = createEngine(makeRuleset(effects), { now: () => 0 });
  const initial = createInitialState(engine.ruleset, "s" as GameSessionId, [...PLAYERS], 7);
  const started = engine.apply(initial, { kind: "start_game" });
  if (started.kind !== "applied") throw new Error(started.reason);
  const declare = (state: CardGameState, declaration: string) =>
    engine.apply(state, { kind: "declare", playerId: "p1" as PlayerId, declaration });
  return { state: started.state, declare };
}

function appliedState(result: ReturnType<ReturnType<typeof start>["declare"]>): CardGameState {
  if (result.kind !== "applied") throw new Error(`expected applied, got: ${result.reason}`);
  return result.state;
}

// ─── Moving a zone into itself ─────────────────────────────────────

describe("moving cards from a zone into itself", () => {
  it("move_top sends the top card to the bottom without duplicating it", () => {
    const { state, declare } = start({ rotate: ["move_top(draw_pile, draw_pile, 1)"] });
    const before = state.zones.draw_pile!.cards;

    const after = appliedState(declare(state, "rotate")).zones.draw_pile!.cards;

    expect(after).toHaveLength(before.length);
    expect(after.map((c) => c.id)).toEqual([...before.slice(1), before[0]!].map((c) => c.id));
  });

  it("move_all leaves the zone's cards in place", () => {
    const { state, declare } = start({ all: ["move_all(draw_pile, draw_pile)"] });
    const before = state.zones.draw_pile!.cards.map((c) => c.id);

    const after = appliedState(declare(state, "all")).zones.draw_pile!.cards.map((c) => c.id);

    expect(after).toEqual(before);
  });

  it("draw into the same zone keeps the card count", () => {
    const { state, declare } = start({ cycle: ["draw(draw_pile, draw_pile, 3)"] });
    const count = state.zones.draw_pile!.cards.length;

    const after = appliedState(declare(state, "cycle"));

    expect(after.zones.draw_pile!.cards).toHaveLength(count);
  });
});

// ─── reset_round() followed by more effects ────────────────────────

describe("reset_round() followed by other effects", () => {
  it("keeps the reset when a later effect writes a variable", () => {
    const { state, declare } = start({
      bump: ['set_var("x", 5)'],
      reset_then_set: ["reset_round()", 'set_var("y", 1)'],
    });

    const bumped = appliedState(declare(state, "bump"));
    expect(bumped.variables.x).toBe(5);

    const after = appliedState(declare(bumped, "reset_then_set"));
    expect(after.variables).toEqual({ x: 0, y: 1 });
  });
});
