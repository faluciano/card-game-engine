import { describe, it, expect } from "vitest";
import type { Player, PlayerId, PlayerView, ValidAction } from "@card-engine/shared";
import { describeGameStatus, hasAnyScore, joinChoices } from "./game-status.js";

// ─── Fixtures ──────────────────────────────────────────────────────

const player = (id: string, name: string): Player =>
  ({ id: id as PlayerId, name, role: "player", connected: true }) as Player;

const PLAYERS = [player("p0", "Felix"), player("p1", "Maria"), player("p2", "James")];

function view(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    players: PLAYERS,
    myPlayerId: "p0" as PlayerId,
    isMyTurn: false,
    activePlayerId: null,
    currentPhase: "dealer_turn",
    scores: {},
    ...overrides,
  } as PlayerView;
}

const action = (label: string, enabled = true): ValidAction => ({
  actionName: label.toLowerCase(),
  label,
  enabled,
});

// ─── joinChoices ───────────────────────────────────────────────────

describe("joinChoices", () => {
  it("reads one, two and three choices naturally", () => {
    expect(joinChoices(["Hit"])).toBe("Hit");
    expect(joinChoices(["Hit", "Stand"])).toBe("Hit or Stand");
    expect(joinChoices(["Hit", "Stand", "Double Down"])).toBe("Hit, Stand or Double Down");
  });

  it("is empty for no choices", () => {
    expect(joinChoices([])).toBe("");
  });
});

// ─── describeGameStatus ────────────────────────────────────────────

describe("describeGameStatus", () => {
  it("says it is your turn and lists the moves you can make", () => {
    const status = describeGameStatus(
      view({ isMyTurn: true, activePlayerId: "p0" as PlayerId, currentPhase: "player_turns" }),
      [action("Hit"), action("Stand"), action("Double Down", false)],
    );
    expect(status).toEqual({ title: "Your turn", detail: "Hit or Stand", tone: "mine" });
  });

  it("calls a phase where everyone acts your move, not your turn", () => {
    const status = describeGameStatus(view({ isMyTurn: true, currentPhase: "round_end" }), [
      action("New Round"),
    ]);
    expect(status.title).toBe("Your move");
  });

  it("names the player whose turn it is", () => {
    expect(describeGameStatus(view({ activePlayerId: "p1" as PlayerId }), []).title).toBe(
      "Maria's turn",
    );
    expect(describeGameStatus(view({ activePlayerId: "p2" as PlayerId }), []).title).toBe(
      "James' turn",
    );
  });

  it("falls back to the phase name while nobody is acting", () => {
    expect(describeGameStatus(view(), [])).toEqual({
      title: "Dealer Turn",
      detail: null,
      tone: "table",
    });
  });
});

// ─── hasAnyScore ───────────────────────────────────────────────────

describe("hasAnyScore", () => {
  it("is false while every player is on zero", () => {
    expect(hasAnyScore(view({ scores: { p0: 0, dealer_score: 19 } }))).toBe(false);
  });

  it("is true once any player has scored", () => {
    expect(hasAnyScore(view({ scores: { p1: 4 } }))).toBe(true);
  });
});
