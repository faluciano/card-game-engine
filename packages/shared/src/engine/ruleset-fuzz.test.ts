// ─── Ruleset Fuzz ──────────────────────────────────────────────────
// Deterministic property test over every shipped ruleset in rulesets/.
// For many seeds and every allowed table size, a seeded "table" of
// players picks random legal moves — enabled declarations with params
// filled per their spec, and playable cards sent to the action's target
// zone — while the host steps paced automatic phases and restarts
// finished games the way the orchestrator (host-core's
// use-game-orchestrator) does. After every step the engine must uphold:
//
// - apply never throws (an ExpressionError / EffectError is a finding)
// - every card of the deck is still somewhere, and card ids stay unique
// - affordances agree with the validator: every enabled action and
//   playable card is accepted, every disabled action and unplayable card
//   is refused, and the chosen move is applied without rejection
// - the version strictly increases on every applied action
// - a player's projected view never carries another player's owner_only
//   card ids, nor any hidden-zone card id
// - the game never stalls: someone can act, or the host has a move
//
// and replaying the recorded actions from the same seed reproduces the
// final state exactly.
//
// The move RNG is separate from the game seed, so the engine's own
// randomness (shuffles) and the players' choices vary independently. A
// failure names ruleset, table size, seed, step, phase and action, so a
// finding reproduces with `fuzzGame(ruleset, players, seed)`.

import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type {
  ActionParamSpec,
  CardGameAction,
  CardGameRuleset,
  CardGameState,
  GameSessionId,
  Player,
  PlayerId,
} from "../types/index";
import type { HostGameState } from "../bridge/host-state";
import { createEngine, createInitialState, type GameEngine } from "./interpreter";
import { getPlayableCardIndices, getValidActions, validateAction } from "./action-validator";
import { createRng, type SeededRng } from "./prng";
import { perPlayerZone } from "./zone-names";
import { createHostClientView } from "../bridge/client-view";
import { createHostInitialState } from "../bridge/host-reducer";
import { loadRuleset } from "../schema/index";

// ─── Configuration ─────────────────────────────────────────────────

const RULESETS_DIR = resolve(import.meta.dirname ?? __dirname, "../../../../rulesets");

/** Seeds per ruleset, spread evenly across its allowed table sizes. */
const SEEDS_PER_RULESET = 200;

/** Steps (player moves + host actions) per game. */
const MAX_STEPS = 300;

/**
 * Consecutive `step_phase` dispatches the orchestrator allows within one
 * phase entry before it gives up (MAX_STEPS_PER_PHASE in
 * use-game-orchestrator.ts). Exceeding it is a stall on a real host.
 */
const MAX_STEPS_PER_PHASE = 30;

/**
 * Per-ruleset budget. A ruleset's 200 games take 1.5–3 s locally; the
 * headroom keeps slower CI runners clear of Vitest's 5 s default.
 */
const FUZZ_TIMEOUT_MS = 30_000;

/** Card instance ids as `createInitialState` mints them. */
const CARD_ID_PATTERN = /card-[0-9a-f]{8}-[0-9a-f]{8}/g;

/** Mixes the game seed into a distinct seed for the players' choices. */
function moveSeed(seed: number): number {
  return Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1) >>> 0;
}

// ─── Fixtures ──────────────────────────────────────────────────────

function loadShippedRulesets(): readonly CardGameRuleset[] {
  return readdirSync(RULESETS_DIR)
    .filter((file) => file.endsWith(".cardgame.json"))
    .sort()
    .map((file) => loadRuleset(JSON.parse(readFileSync(resolve(RULESETS_DIR, file), "utf-8"))));
}

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i}` as PlayerId,
    name: `Player ${i}`,
    role: "player",
    connected: true,
  }));
}

/** Every table size the ruleset allows. */
function playerCounts(ruleset: CardGameRuleset): readonly number[] {
  const { min, max } = ruleset.meta.players;
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

/** Phases a player or the host acts in, which a healthy run must reach. */
function interactivePhases(ruleset: CardGameRuleset): readonly string[] {
  return ruleset.phases
    .filter((p) => p.kind !== "automatic" || (p.onStep?.length ?? 0) > 0)
    .map((p) => p.name);
}

// ─── Move Generation ───────────────────────────────────────────────

/** Players who may act: everyone in an `all_players` phase, else the current player. */
function actingPlayers(engine: GameEngine, state: CardGameState): readonly number[] {
  const phase = engine.phaseMachine.findPhase(state.currentPhase);
  if (!phase || phase.kind === "automatic") return [];
  return phase.kind === "all_players" ? state.players.map((_, i) => i) : [state.currentPlayerIndex];
}

/** What the affordances say about one player's options right now. */
interface OfferedMoves {
  /** Concrete moves the UI offers: enabled declares and playable cards. */
  readonly moves: readonly CardGameAction[];
  /** Concrete moves the UI withholds: disabled declares and unplayable cards. */
  readonly withheld: readonly CardGameAction[];
  /** Enabled declares whose params cannot be filled with a legal value. */
  readonly unfillable: readonly string[];
}

/** Fills a declare's params per their spec kinds, or returns null when impossible. */
function fillParams(
  state: CardGameState,
  playerIndex: number,
  specs: Readonly<Record<string, ActionParamSpec>>,
  rng: SeededRng,
): Record<string, string | number> | null {
  const hand = state.zones[perPlayerZone("hand", playerIndex)]?.cards ?? [];
  const params: Record<string, string | number> = {};
  for (const [name, spec] of Object.entries(specs)) {
    if (spec.kind === "other_player") {
      const others = state.players.map((_, i) => i).filter((i) => i !== playerIndex);
      if (others.length === 0) return null;
      params[name] = others[rng.nextInt(0, others.length)]!;
    } else {
      if (hand.length === 0) return null;
      params[name] = hand[rng.nextInt(0, hand.length)]!.rank;
    }
  }
  return params;
}

/**
 * Every concrete move the affordances offer a player right now, and every
 * one they withhold. An enabled declare whose params cannot be filled
 * (e.g. `selected_card_rank` with an empty hand) is reported separately:
 * the UI shows it, but no legal message exists for it.
 */
function offeredMoves(
  engine: GameEngine,
  state: CardGameState,
  playerIndex: number,
  rng: SeededRng,
): OfferedMoves {
  const player = state.players[playerIndex]!;
  const handZone = perPlayerZone("hand", playerIndex);
  const hand = state.zones[handZone]?.cards ?? [];
  const moves: CardGameAction[] = [];
  const withheld: CardGameAction[] = [];
  const unfillable: string[] = [];

  for (const action of getValidActions(state, player.id, engine.phaseMachine)) {
    if (action.actionName === "play_card") {
      const playable = new Set(
        action.enabled
          ? getPlayableCardIndices(state, engine.ruleset, playerIndex, engine.phaseMachine)
          : [],
      );
      hand.forEach((card, i) => {
        const move: CardGameAction = {
          kind: "play_card",
          playerId: player.id,
          cardId: card.id,
          fromZone: handZone,
          toZone: action.targetZone ?? "discard",
        };
        (playable.has(i) ? moves : withheld).push(move);
      });
      continue;
    }

    const params = fillParams(state, playerIndex, action.params ?? {}, rng);
    if (!params) {
      if (action.enabled) unfillable.push(action.actionName);
      continue;
    }
    const move: CardGameAction = {
      kind: "declare",
      playerId: player.id,
      declaration: action.actionName,
      params,
    };
    (action.enabled ? moves : withheld).push(move);
  }

  return { moves, withheld, unfillable };
}

/** The action the host's orchestrator would dispatch now, if any. */
function hostAction(engine: GameEngine, state: CardGameState): CardGameAction | null {
  if (state.status.kind === "finished") return { kind: "reset_round" };
  const phase = engine.phaseMachine.findPhase(state.currentPhase);
  if (phase?.kind === "automatic" && (phase.onStep?.length ?? 0) > 0) {
    return { kind: "step_phase" };
  }
  return null;
}

// ─── Invariants ────────────────────────────────────────────────────

function effectiveVisibilityKind(state: CardGameState, zoneName: string): string {
  const zone = state.zones[zoneName]!;
  const override = zone.definition.phaseOverrides?.find((o) => o.phase === state.currentPhase);
  return (override?.visibility ?? zone.definition.visibility).kind;
}

/** Ids of cards `viewer` must never receive: others' owner_only zones and hidden zones. */
function secretCardIds(state: CardGameState, viewer: number): Set<string> {
  const ids = new Set<string>();
  for (const [name, zone] of Object.entries(state.zones)) {
    const kind = effectiveVisibilityKind(state, name);
    if (kind === "hidden") {
      for (const card of zone.cards) ids.add(card.id);
      continue;
    }
    if (kind !== "owner_only") continue;
    // A per-player zone belongs to its seat; a shared one to the roles it names.
    const seat = name.match(/:(\d+)$/);
    const isOwner = seat
      ? Number(seat[1]) === viewer
      : zone.definition.owners.includes(state.players[viewer]!.role);
    if (isOwner) continue;
    for (const card of zone.cards) ids.add(card.id);
  }
  return ids;
}

/** The serialized projection a player's phone receives, leaked ids and all. */
function leakedCardIds(state: CardGameState, viewer: number): readonly string[] {
  const host: HostGameState = {
    ...createHostInitialState(),
    screen: { tag: "game_table", ruleset: state.ruleset },
    engineState: state,
  };
  const view = JSON.stringify(createHostClientView(host, state.players[viewer]!.id));
  const secret = secretCardIds(state, viewer);
  return (view.match(CARD_ID_PATTERN) ?? []).filter((id) => secret.has(id));
}

/** Returns a description of the first broken state invariant, or null. */
function checkState(
  state: CardGameState,
  previous: CardGameState,
  deckSize: number,
): string | null {
  if (state.version <= previous.version) {
    return `version did not increase (${previous.version} -> ${state.version})`;
  }

  const all = Object.values(state.zones).flatMap((zone) => zone.cards);
  if (all.length !== deckSize) {
    return `card count ${all.length}, expected ${deckSize}`;
  }
  if (new Set(all.map((c) => c.id)).size !== all.length) {
    return "duplicate card instance ids";
  }

  // Projecting a view costs more than the rest of a step together, so each
  // step checks one seat, rotating with the version; over a game every
  // seat's view is checked many times.
  const viewer = state.version % state.players.length;
  const leaked = leakedCardIds(state, viewer);
  if (leaked.length > 0) {
    return `player ${viewer}'s view leaks secret card ids ${leaked.join(", ")}`;
  }
  return null;
}

/** Returns a description of the first affordance the validator disagrees with, or null. */
function checkAffordances(
  engine: GameEngine,
  state: CardGameState,
  offered: readonly OfferedMoves[],
): string | null {
  for (const { moves, withheld } of offered) {
    for (const move of moves) {
      const result = validateAction(state, move, engine.phaseMachine);
      if (!result.valid) {
        return `offered ${JSON.stringify(move)} is refused: ${result.reason}`;
      }
    }
    for (const move of withheld) {
      if (validateAction(state, move, engine.phaseMachine).valid) {
        return `withheld ${JSON.stringify(move)} is accepted`;
      }
    }
  }
  return null;
}

// ─── Game Runner ───────────────────────────────────────────────────

interface Finding {
  readonly ruleset: string;
  readonly players: number;
  readonly seed: number;
  readonly step: number;
  readonly phase: string;
  readonly action: CardGameAction | null;
  readonly problem: string;
}

interface FuzzResult {
  readonly finding: Finding | null;
  readonly actions: readonly CardGameAction[];
  readonly finalState: CardGameState;
  readonly phasesSeen: ReadonlySet<string>;
}

function startState(ruleset: CardGameRuleset, playerCount: number, seed: number): CardGameState {
  return createInitialState(ruleset, "fuzz" as GameSessionId, makePlayers(playerCount), seed);
}

/** Plays one seeded game, stopping at the first broken invariant. */
function fuzzGame(ruleset: CardGameRuleset, playerCount: number, seed: number): FuzzResult {
  const engine = createEngine(ruleset, { now: () => 0 });
  const rng = createRng(moveSeed(seed));
  const initial = startState(ruleset, playerCount, seed);
  const deckSize = Object.values(initial.zones).reduce((n, zone) => n + zone.cards.length, 0);
  const actions: CardGameAction[] = [];
  const phasesSeen = new Set<string>();
  let pacedSteps = 0;
  let pacedPhase: string | null = null;
  let state = initial;

  const report = (step: number, action: CardGameAction | null, problem: string): FuzzResult => ({
    finding: {
      ruleset: ruleset.meta.slug,
      players: playerCount,
      seed,
      step,
      phase: state.currentPhase,
      action,
      problem,
    },
    actions,
    finalState: state,
    phasesSeen,
  });

  /** Applies an action the affordances (or the host) say is legal. */
  const apply = (action: CardGameAction): string | null => {
    let result: ReturnType<GameEngine["apply"]>;
    try {
      result = engine.apply(state, action);
    } catch (error) {
      const { name, message } = error as Error;
      return `apply threw ${name}: ${message}`;
    }
    if (result.kind === "rejected") return `rejected: ${result.reason}`;
    const broken = checkState(result.state, state, deckSize);
    actions.push(action);
    state = result.state;
    phasesSeen.add(state.currentPhase);
    return broken;
  };

  const startProblem = apply({ kind: "start_game" });
  if (startProblem) return report(-1, { kind: "start_game" }, startProblem);

  for (let step = 0; step < MAX_STEPS; step++) {
    // ── Host orchestrator ──────────────────────────────────────
    const host = hostAction(engine, state);
    if (host) {
      if (host.kind === "step_phase") {
        if (pacedPhase !== state.currentPhase) {
          pacedPhase = state.currentPhase;
          pacedSteps = 0;
        }
        pacedSteps++;
        if (pacedSteps > MAX_STEPS_PER_PHASE) {
          return report(step, host, `paced phase still running after ${MAX_STEPS_PER_PHASE} steps`);
        }
      }
      const problem = apply(host);
      if (problem) return report(step, host, problem);
      continue;
    }
    pacedPhase = null;

    // ── Players ────────────────────────────────────────────────
    let offered: OfferedMoves[];
    try {
      offered = actingPlayers(engine, state).map((i) => offeredMoves(engine, state, i, rng));
    } catch (error) {
      const { name, message } = error as Error;
      return report(step, null, `affordances threw ${name}: ${message}`);
    }

    const unfillable = offered.flatMap((o) => o.unfillable);
    if (unfillable.length > 0) {
      return report(step, null, `enabled but unfillable params: ${unfillable.join(", ")}`);
    }
    const disagreement = checkAffordances(engine, state, offered);
    if (disagreement) return report(step, null, disagreement);

    const options = offered.flatMap((o) => o.moves);
    if (options.length === 0) {
      return report(step, null, `stalled (${state.status.kind}): nobody can act, host has no move`);
    }

    const action = options[rng.nextInt(0, options.length)]!;
    const problem = apply(action);
    if (problem) return report(step, action, problem);
  }

  return { finding: null, actions, finalState: state, phasesSeen };
}

/** Re-applies recorded actions from the same seed; returns the final state. */
function replay(
  ruleset: CardGameRuleset,
  playerCount: number,
  seed: number,
  actions: readonly CardGameAction[],
): CardGameState {
  const engine = createEngine(ruleset, { now: () => 0 });
  return actions.reduce(
    (state, action) => engine.reduce(state, action),
    startState(ruleset, playerCount, seed),
  );
}

function describeFinding(f: Finding): string {
  return (
    `${f.ruleset} with ${f.players} players, seed ${f.seed}, step ${f.step} ` +
    `(phase ${f.phase}), action ${JSON.stringify(f.action)}: ${f.problem}`
  );
}

// ─── Tests ─────────────────────────────────────────────────────────

describe("ruleset fuzz", () => {
  const rulesets = loadShippedRulesets();

  it("finds the shipped rulesets", () => {
    expect(rulesets.length).toBeGreaterThanOrEqual(5);
  });

  for (const ruleset of rulesets) {
    const counts = playerCounts(ruleset);

    const name = `upholds engine invariants for ${ruleset.meta.name} over ${SEEDS_PER_RULESET} seeds`;
    it(name, { timeout: FUZZ_TIMEOUT_MS }, () => {
      const findings: string[] = [];
      const phasesSeen = new Set<string>();

      for (let seed = 1; seed <= SEEDS_PER_RULESET; seed++) {
        const playerCount = counts[seed % counts.length]!;
        const result = fuzzGame(ruleset, playerCount, seed);
        for (const phase of result.phasesSeen) phasesSeen.add(phase);

        if (result.finding) {
          findings.push(describeFinding(result.finding));
          continue;
        }

        const replayed = replay(ruleset, playerCount, seed, result.actions);
        if (!isDeepStrictEqual(replayed, result.finalState)) {
          findings.push(
            `${ruleset.meta.slug} with ${playerCount} players, seed ${seed}: replay diverged`,
          );
        }
      }

      expect(findings).toEqual([]);
      // Guard against a harness that "passes" by never getting anywhere:
      // every phase a player or the host acts in must have been reached.
      expect([...phasesSeen].sort()).toEqual(
        expect.arrayContaining([...interactivePhases(ruleset)].sort()),
      );
    });
  }
});
