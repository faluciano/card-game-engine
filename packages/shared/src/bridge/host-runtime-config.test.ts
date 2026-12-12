import { describe, it, expect } from "vitest";
import type { IPlayer } from "@couch-kit/core";
import type { CardGameRuleset } from "../types/index";
import type { HostGameState, HostScreen } from "./host-state";
import {
  canJoinHost,
  createHostRuntimeConfig,
  JOIN_REJECTED_IN_PROGRESS,
} from "./host-runtime-config";
import { createHostClientView } from "./client-view";
import { authorizeHostAction } from "./host-action-guard";
import { createHostInitialState, hostReducer } from "./host-reducer";

// ─── Fixtures ──────────────────────────────────────────────────────

function makeRuleset(max: number): CardGameRuleset {
  return {
    meta: { name: "Duel", slug: "duel", version: "1.0.0", author: "t", players: { min: 1, max } },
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

function stateWith(
  screen: HostScreen,
  ...entries: readonly (readonly [string, boolean])[]
): HostGameState {
  const players: Record<string, IPlayer> = Object.fromEntries(
    entries.map(([id, connected]) => [id, { id, name: id, isHost: false, connected }]),
  );
  return { ...createHostInitialState(), screen, players };
}

const newcomer = { playerId: "new", isReconnect: false } as const;
const returning = { playerId: "a", isReconnect: true } as const;

// ─── createHostRuntimeConfig ───────────────────────────────────────

describe("createHostRuntimeConfig", () => {
  it("projects state per player, so no host broadcasts every hand", () => {
    expect(createHostRuntimeConfig().project).toBe(createHostClientView);
  });

  it("guards phone actions with the host action guard", () => {
    expect(createHostRuntimeConfig().authorizeAction).toBe(authorizeHostAction);
  });

  it("admits players with the shared join rule, so TV and browser agree", () => {
    expect(createHostRuntimeConfig().canJoin).toBe(canJoinHost);
  });

  it("runs the bridge reducer from a fresh initial state", () => {
    const config = createHostRuntimeConfig();
    expect(config.reducer).toBe(hostReducer);
    expect(config.initialState).toEqual(createHostInitialState());
  });
});

// ─── canJoinHost ───────────────────────────────────────────────────

describe("canJoinHost", () => {
  it("admits anyone while the library is open", () => {
    const state = stateWith({ tag: "ruleset_picker" }, ["a", true], ["b", true]);
    expect(canJoinHost(state, newcomer)).toBe(true);
  });

  it("admits a newcomer to a lobby with room", () => {
    const state = stateWith({ tag: "lobby", ruleset: makeRuleset(3) }, ["a", true], ["b", true]);
    expect(canJoinHost(state, newcomer)).toBe(true);
  });

  it("refuses a newcomer once the lobby holds the ruleset's maximum", () => {
    const state = stateWith({ tag: "lobby", ruleset: makeRuleset(2) }, ["a", true], ["b", true]);
    expect(canJoinHost(state, newcomer)).toEqual({
      reject: "This lobby is full: Duel allows up to 2 players.",
    });
  });

  it("uses the singular for a one-player ruleset", () => {
    const state = stateWith({ tag: "lobby", ruleset: makeRuleset(1) }, ["a", true]);
    expect(canJoinHost(state, newcomer)).toEqual({
      reject: "This lobby is full: Duel allows up to 1 player.",
    });
  });

  it("does not count a dropped phone against the lobby, like the Start button", () => {
    const state = stateWith(
      { tag: "lobby", ruleset: makeRuleset(2) },
      ["a", true],
      ["gone", false],
    );
    expect(canJoinHost(state, newcomer)).toBe(true);
  });

  it("refuses a newcomer while a game is on the table", () => {
    const state = stateWith({ tag: "game_table", ruleset: makeRuleset(4) }, ["a", true]);
    expect(canJoinHost(state, newcomer)).toEqual({ reject: JOIN_REJECTED_IN_PROGRESS });
  });

  it("always lets a returning player back in, mid-game or in a full lobby", () => {
    const table = stateWith({ tag: "game_table", ruleset: makeRuleset(2) }, ["a", false]);
    expect(canJoinHost(table, returning)).toBe(true);

    const full = stateWith({ tag: "lobby", ruleset: makeRuleset(1) }, ["a", true], ["b", true]);
    expect(canJoinHost(full, returning)).toBe(true);
  });
});
