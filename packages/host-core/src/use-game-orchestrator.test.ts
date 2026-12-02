// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { CardGameState, HostGameState } from "@card-engine/shared";
import { useGameOrchestrator } from "./use-game-orchestrator";

// ─── Fixtures ──────────────────────────────────────────────────────
// The orchestrator reads only the screen tag, the engine status, the current
// phase (and its definition) and the version, so the engine state here is a
// partial one cast to the full type.

const PHASES = [
  { name: "player_turns", kind: "turn_based", actions: [], transitions: [] },
  {
    name: "dealer_turn",
    kind: "automatic",
    actions: [],
    transitions: [],
    onStep: ["draw(draw_pile, dealer_hand, 1)"],
  },
  {
    name: "deal",
    kind: "automatic",
    actions: [],
    transitions: [],
    onEnter: ["shuffle(draw_pile)"],
  },
];

function tableState(
  currentPhase: string,
  version: number,
  status: CardGameState["status"] = { kind: "in_progress", startedAt: 0 },
): HostGameState {
  const engineState = {
    ruleset: { phases: PHASES },
    currentPhase,
    version,
    status,
  } as unknown as CardGameState;
  return {
    status: "game:in_progress",
    players: {},
    screen: { tag: "game_table", ruleset: engineState.ruleset },
    engineState,
    installedSlugs: [],
    pendingInstall: null,
    pendingUninstall: null,
  };
}

const FINISHED: CardGameState["status"] = { kind: "finished", winnerId: null, finishedAt: 0 };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ─── Paced automatic phases ────────────────────────────────────────

describe("useGameOrchestrator — paced automatic phases", () => {
  it("steps a paced phase every 900 ms, re-arming on each new version", () => {
    const dispatch = vi.fn();
    const { rerender } = renderHook(({ state }) => useGameOrchestrator(state, dispatch), {
      initialProps: { state: tableState("dealer_turn", 1) },
    });

    act(() => vi.advanceTimersByTime(899));
    expect(dispatch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(dispatch).toHaveBeenCalledWith({ type: "STEP_PHASE" });

    // No new version yet: no second step.
    act(() => vi.advanceTimersByTime(2000));
    expect(dispatch).toHaveBeenCalledTimes(1);

    rerender({ state: tableState("dealer_turn", 2) });
    act(() => vi.advanceTimersByTime(900));
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it("does not step a turn-based phase or an automatic one with no onStep", () => {
    const dispatch = vi.fn();
    const { rerender } = renderHook(({ state }) => useGameOrchestrator(state, dispatch), {
      initialProps: { state: tableState("player_turns", 1) },
    });
    rerender({ state: tableState("deal", 2) });

    act(() => vi.advanceTimersByTime(10_000));
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("stops after 30 steps in one phase and says so", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const dispatch = vi.fn();
    const { rerender } = renderHook(({ state }) => useGameOrchestrator(state, dispatch), {
      initialProps: { state: tableState("dealer_turn", 0) },
    });

    for (let version = 1; version <= 31; version++) {
      act(() => vi.advanceTimersByTime(900));
      rerender({ state: tableState("dealer_turn", version) });
    }
    act(() => vi.advanceTimersByTime(10_000));

    expect(dispatch).toHaveBeenCalledTimes(30);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('"dealer_turn"'));
  });

  it("starts counting again when the paced phase is entered anew", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const dispatch = vi.fn();
    const { rerender } = renderHook(({ state }) => useGameOrchestrator(state, dispatch), {
      initialProps: { state: tableState("dealer_turn", 0) },
    });
    for (let version = 1; version <= 20; version++) {
      act(() => vi.advanceTimersByTime(900));
      rerender({ state: tableState("dealer_turn", version) });
    }

    // Through a turn-based phase and back: a fresh budget.
    rerender({ state: tableState("player_turns", 100) });
    for (let version = 101; version <= 125; version++) {
      rerender({ state: tableState("dealer_turn", version) });
      act(() => vi.advanceTimersByTime(900));
    }

    expect(dispatch).toHaveBeenCalledTimes(45);
  });
});

// ─── Finished games ────────────────────────────────────────────────

describe("useGameOrchestrator — finished games", () => {
  it("resets 5 s after the game finishes", () => {
    const dispatch = vi.fn();
    renderHook(() => useGameOrchestrator(tableState("round_end", 9, FINISHED), dispatch));

    act(() => vi.advanceTimersByTime(4999));
    expect(dispatch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(dispatch).toHaveBeenCalledWith({ type: "RESET_ROUND" });
  });

  it("cancels the pending reset when the table is left", () => {
    const dispatch = vi.fn();
    const finished = tableState("round_end", 9, FINISHED);
    const { rerender } = renderHook(({ state }) => useGameOrchestrator(state, dispatch), {
      initialProps: { state: finished },
    });

    rerender({
      state: { ...finished, screen: { tag: "ruleset_picker" }, engineState: null },
    });
    act(() => vi.advanceTimersByTime(10_000));
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("cancels pending timers on unmount", () => {
    const dispatch = vi.fn();
    const { unmount } = renderHook(() =>
      useGameOrchestrator(tableState("dealer_turn", 1), dispatch),
    );
    unmount();
    act(() => vi.advanceTimersByTime(10_000));
    expect(dispatch).not.toHaveBeenCalled();
  });
});
