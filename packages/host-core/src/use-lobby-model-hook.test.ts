// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import type { CardGameRuleset, HostGameState } from "@card-engine/shared";
import { createHostInitialState, hostReducer } from "@card-engine/shared";
import { useLobbyModel } from "./use-lobby-model";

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

function lobby(min: number, max: number, roster: Readonly<Record<string, boolean>>): HostGameState {
  const state = hostReducer(createHostInitialState(), {
    type: "SELECT_RULESET",
    ruleset: makeRuleset(min, max),
  });
  const players = Object.fromEntries(
    Object.entries(roster).map(([id, connected]) => [
      id,
      { id, name: id, isHost: false, connected },
    ]),
  );
  return { ...state, players };
}

afterEach(cleanup);

// ─── useLobbyModel ─────────────────────────────────────────────────

describe("useLobbyModel", () => {
  it("disables Start and says why when there are too many players", () => {
    const dispatch = vi.fn();
    const { result } = renderHook(() =>
      useLobbyModel(lobby(2, 2, { a: true, b: true, c: true }), dispatch),
    );
    const model = result.current;
    if (model.kind !== "lobby") throw new Error("expected the lobby");

    expect(model.canStart).toBe(false);
    expect(model.startBlockedReason).toBe("Too many players: Duel allows up to 2");
    model.start();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("does not count a disconnected phone toward the minimum", () => {
    const { result } = renderHook(() => useLobbyModel(lobby(2, 4, { a: true, b: false }), vi.fn()));
    const model = result.current;
    if (model.kind !== "lobby") throw new Error("expected the lobby");

    expect(model.canStart).toBe(false);
    expect(model.startBlockedReason).toBe("Waiting for 1 more player");
  });

  it("enables Start, with no reason, exactly when the reducer would start", () => {
    const state = lobby(2, 2, { a: true, b: true, gone: false });
    const dispatch = vi.fn();
    const { result } = renderHook(() => useLobbyModel(state, dispatch));
    const model = result.current;
    if (model.kind !== "lobby") throw new Error("expected the lobby");

    expect(model.canStart).toBe(true);
    expect(model.startBlockedReason).toBeNull();
    model.start();
    expect(dispatch).toHaveBeenCalledWith({ type: "START_GAME" });
    expect(hostReducer(state, { type: "START_GAME", seed: 1 }).screen.tag).toBe("game_table");
  });
});
