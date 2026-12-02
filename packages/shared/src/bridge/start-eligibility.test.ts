import { describe, it, expect } from "vitest";
import type { IPlayer } from "@couch-kit/core";
import type { CardGameRuleset } from "../types/index";
import { getStartEligibility } from "./start-eligibility";
import { createHostInitialState, hostReducer } from "./host-reducer";

// ─── Fixtures ──────────────────────────────────────────────────────

function makeRuleset(min: number, max: number): CardGameRuleset {
  return {
    meta: { name: "Duel", slug: "duel", version: "1.0.0", author: "t", players: { min, max } },
    deck: { preset: "standard_52", copies: 1, cardValues: { A: { kind: "fixed", value: 1 } } },
    zones: [
      { name: "hand", visibility: { kind: "owner_only" }, owners: ["player"] },
      { name: "draw_pile", visibility: { kind: "hidden" }, owners: [] },
    ],
    roles: [{ name: "player", isHuman: true, count: "per_player" }],
    phases: [{ name: "play", kind: "turn_based", actions: [], transitions: [] }],
    scoring: { method: "card_count(hand)", winCondition: "highest_wins" },
    ui: { layout: "semicircle", tableColor: "felt_green" },
  };
}

function players(...entries: readonly (readonly [string, boolean])[]): Record<string, IPlayer> {
  return Object.fromEntries(
    entries.map(([id, connected]) => [id, { id, name: id, isHost: false, connected }]),
  );
}

// ─── getStartEligibility ───────────────────────────────────────────

describe("getStartEligibility", () => {
  it("deals in the connected players when their count fits", () => {
    const result = getStartEligibility(players(["a", true], ["b", true]), makeRuleset(2, 2));
    expect(result).toEqual({ canStart: true, playerIds: ["a", "b"] });
  });

  it("leaves a disconnected player out instead of dealing them in", () => {
    const result = getStartEligibility(
      players(["a", true], ["gone", false], ["b", true]),
      makeRuleset(2, 2),
    );
    expect(result).toEqual({ canStart: true, playerIds: ["a", "b"] });
  });

  it("says how many more players are needed", () => {
    expect(getStartEligibility(players(["a", true], ["b", false]), makeRuleset(2, 4))).toEqual({
      canStart: false,
      reason: "Waiting for 1 more player",
    });
    expect(getStartEligibility({}, makeRuleset(3, 4))).toEqual({
      canStart: false,
      reason: "Waiting for 3 more players",
    });
  });

  it("refuses more players than the ruleset allows", () => {
    const result = getStartEligibility(
      players(["a", true], ["b", true], ["c", true]),
      makeRuleset(2, 2),
    );
    expect(result).toEqual({ canStart: false, reason: "Too many players: Duel allows up to 2" });
  });

  it("needs at least one player even when the ruleset's minimum is zero", () => {
    expect(getStartEligibility({}, makeRuleset(0, 4)).canStart).toBe(false);
  });
});

// ─── START_GAME uses the same rule ─────────────────────────────────

describe("START_GAME", () => {
  function lobbyWith(roster: Record<string, IPlayer>, min: number, max: number) {
    const state = hostReducer(createHostInitialState(), {
      type: "SELECT_RULESET",
      ruleset: makeRuleset(min, max),
    });
    return { ...state, players: roster };
  }

  it("starts with only the connected players", () => {
    const next = hostReducer(lobbyWith(players(["a", true], ["gone", false], ["b", true]), 2, 2), {
      type: "START_GAME",
      seed: 1,
    });
    expect(next.screen.tag).toBe("game_table");
    expect(next.engineState?.players.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("stays in the lobby when the lobby would refuse to start", () => {
    const lobby = lobbyWith(players(["a", true], ["b", true], ["c", true]), 2, 2);
    expect(hostReducer(lobby, { type: "START_GAME", seed: 1 })).toBe(lobby);
  });
});
