// ─── Preview Fixtures ──────────────────────────────────────────────
// Builds PlayingScreen props from the real engine, for the dev-only
// preview page (preview.html) and the no-scroll Playwright test.
//
// Nothing here is hand-written state: a ruleset from `rulesets/` is parsed
// with the real schema, a game is started through `hostReducer` exactly as
// the TV host does it, real moves are applied, and the phone's props come
// from `createHostClientView` — the projection the host sends each phone.
// Every game uses a fixed seed, so a scenario always deals the same cards.

import type {
  CardGameRuleset,
  HostAction,
  HostGameState,
  PlayerId,
  PlayerView,
  RulesetSummary,
  ValidAction,
} from "@card-engine/shared";
import { createHostClientView, createHostInitialState, hostReducer } from "@card-engine/shared";

// ─── Types ─────────────────────────────────────────────────────────

/** What to do after the deal. */
export type PreviewScenario = "start" | "hit" | "round-end";

export const PREVIEW_SCENARIOS: readonly PreviewScenario[] = ["start", "hit", "round-end"];

export interface PreviewRequest {
  /** Ruleset slug, i.e. `rulesets/<slug>.cardgame.json`. */
  readonly ruleset: string;
  /** Seats at the table; defaults to the ruleset's maximum (capped). */
  readonly players?: number;
  readonly scenario: PreviewScenario;
  /** `hit` / `round-end`: how many cards player 0 should end up holding. */
  readonly cards?: number;
  /** Game seed; `hit` / `round-end` search upwards from it. */
  readonly seed?: number;
}

/** Exactly the props PlayingScreen needs (minus the send function). */
export interface PreviewFixture {
  readonly playerView: PlayerView;
  readonly validActions: readonly ValidAction[];
  readonly playableCardIds: ReadonlySet<string>;
  /** The game's summary, for the "How to play" button. */
  readonly ruleset: RulesetSummary | null;
  /** One line describing what was built, shown by the preview page. */
  readonly summary: string;
}

export class PreviewFixtureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PreviewFixtureError";
  }
}

// ─── Constants ─────────────────────────────────────────────────────

/** The most seats the preview fills, whatever the ruleset allows. */
export const MAX_PREVIEW_PLAYERS = 6;

export const DEFAULT_PREVIEW_SEED = 20_261_211;

/** Default hand size for the `hit` and `round-end` scenarios. */
export const DEFAULT_HIT_CARDS = 6;

/** How many consecutive seeds `hit` tries before settling for the best. */
const SEED_SEARCH_LIMIT = 2_000;

/** Safety cap on host actions while driving a game to a phase. */
const MAX_DRIVE_STEPS = 200;

/** Realistic, longish names so labels get the width they get in real games. */
const PLAYER_NAMES: readonly string[] = [
  "Alexandra",
  "Benjamin",
  "Charlotte",
  "Dominic",
  "Evangeline",
  "Frederick",
];

// ─── Rulesets ──────────────────────────────────────────────────────

const RULESET_MODULES = import.meta.glob<unknown>("../../../../rulesets/*.cardgame.json", {
  import: "default",
});

/** Slugs of every ruleset in `rulesets/`, sorted. */
export function listPreviewRulesets(): readonly string[] {
  return Object.keys(RULESET_MODULES)
    .map((path) => slugFromPath(path))
    .sort();
}

function slugFromPath(path: string): string {
  const file = path.split("/").pop() ?? path;
  return file.replace(/\.cardgame\.json$/, "");
}

async function loadPreviewRuleset(slug: string): Promise<CardGameRuleset> {
  const entry = Object.entries(RULESET_MODULES).find(([path]) => slugFromPath(path) === slug);
  if (!entry) {
    throw new PreviewFixtureError(
      `Unknown ruleset "${slug}". Known: ${listPreviewRulesets().join(", ")}`,
    );
  }
  const [, load] = entry;
  const raw = await load();
  const { loadRuleset } = await import("@card-engine/shared/schema");
  return loadRuleset(raw);
}

// ─── Game Driving ──────────────────────────────────────────────────

function playerIdAt(index: number): PlayerId {
  return `preview-player-${index}` as PlayerId;
}

function seatCount(ruleset: CardGameRuleset, requested: number | undefined): number {
  const { min, max } = ruleset.meta.players;
  const cap = Math.min(max, MAX_PREVIEW_PLAYERS);
  const count = requested ?? cap;
  if (count < min || count > cap) {
    throw new PreviewFixtureError(
      `${ruleset.meta.slug} seats ${min}–${cap} players in the preview, not ${count}`,
    );
  }
  return count;
}

/** A started game: lobby filled with `players` seats, then START_GAME. */
function startGame(ruleset: CardGameRuleset, players: number, seed: number): HostGameState {
  const seats: HostGameState["players"] = {};
  for (let i = 0; i < players; i++) {
    const id = playerIdAt(i);
    seats[id] = { id, name: PLAYER_NAMES[i] ?? `Player ${i + 1}`, isHost: false, connected: true };
  }

  let state = hostReducer(createHostInitialState(), { type: "SELECT_RULESET", ruleset });
  state = { ...state, players: seats };
  state = hostReducer(state, { type: "START_GAME", seed });
  if (state.engineState === null) {
    throw new PreviewFixtureError(`${ruleset.meta.slug} did not start with ${players} players`);
  }
  return state;
}

/** Applies a host action and fails loudly if the engine refused it. */
function apply(state: HostGameState, action: HostAction): HostGameState {
  const next = hostReducer(state, action);
  if (next === state || next.engineState === state.engineState) {
    const reason = next.actionError?.reason ?? "no state change";
    throw new PreviewFixtureError(`Engine refused ${JSON.stringify(action)}: ${reason}`);
  }
  return next;
}

function engineOf(state: HostGameState): NonNullable<HostGameState["engineState"]> {
  if (state.engineState === null) throw new PreviewFixtureError("Game has no engine state");
  return state.engineState;
}

function isEnabled(state: HostGameState, playerIndex: number, actionName: string): boolean {
  const view = createHostClientView(state, playerIdAt(playerIndex));
  return view.validActions.some((a) => a.actionName === actionName && a.enabled);
}

function declare(state: HostGameState, playerIndex: number, declaration: string): HostGameState {
  return apply(state, {
    type: "GAME_ACTION",
    action: { kind: "declare", playerId: playerIdAt(playerIndex), declaration },
    timestamp: 0,
  });
}

function handSize(state: HostGameState, playerIndex: number): number {
  return engineOf(state).zones[`hand:${playerIndex}`]?.cards.length ?? 0;
}

/** Player 0 hits while it is their turn, they may, and the hand is short. */
function hitUntil(state: HostGameState, cards: number): HostGameState {
  let current = state;
  for (let step = 0; step < MAX_DRIVE_STEPS; step++) {
    const engine = engineOf(current);
    if (engine.currentPlayerIndex !== 0) return current;
    if (handSize(current, 0) >= cards) return current;
    if (!isEnabled(current, 0, "hit")) return current;
    current = declare(current, 0, "hit");
  }
  return current;
}

/**
 * Plays out the round: whoever's turn it is stands, then automatic paced
 * phases (the dealer drawing) are stepped like the orchestrator does,
 * until the `round_end` phase.
 */
function driveToRoundEnd(state: HostGameState): HostGameState {
  let current = state;
  for (let step = 0; step < MAX_DRIVE_STEPS; step++) {
    const engine = engineOf(current);
    if (engine.currentPhase === "round_end") return current;

    const phase = engine.ruleset.phases.find((p) => p.name === engine.currentPhase);
    if (phase?.kind === "turn_based") {
      current = declare(current, engine.currentPlayerIndex, "stand");
      continue;
    }
    if (phase?.kind === "automatic") {
      current = apply(current, { type: "STEP_PHASE" });
      continue;
    }
    throw new PreviewFixtureError(
      `Cannot drive ${engine.ruleset.meta.slug} past phase "${engine.currentPhase}"`,
    );
  }
  throw new PreviewFixtureError("Round did not end within the step limit");
}

/**
 * Searches seeds upwards from `seed` for a deal where player 0 can hit to
 * `cards` cards without reaching 21. Settles for the longest hand found.
 */
function findHitGame(
  ruleset: CardGameRuleset,
  players: number,
  seed: number,
  cards: number,
): { readonly state: HostGameState; readonly seed: number } {
  // Still on turn (not bust, not at 21) beats a longer but finished hand:
  // the screen should show the long hand *and* the Hit / Stand buttons.
  const rank = (state: HostGameState): number =>
    handSize(state, 0) + (isEnabled(state, 0, "stand") ? 1_000 : 0);

  let best: { readonly state: HostGameState; readonly seed: number } | null = null;
  for (let offset = 0; offset < SEED_SEARCH_LIMIT; offset++) {
    const candidateSeed = seed + offset;
    const state = hitUntil(startGame(ruleset, players, candidateSeed), cards);
    if (best === null || rank(state) > rank(best.state)) {
      best = { state, seed: candidateSeed };
    }
    if (rank(state) >= 1_000 + cards) break;
  }
  if (best === null) throw new PreviewFixtureError("Seed search produced no game");
  return best;
}

// ─── Fixture ───────────────────────────────────────────────────────

function toFixture(state: HostGameState, summary: string): PreviewFixture {
  const view = createHostClientView(state, playerIdAt(0));
  if (view.playerView === null) {
    throw new PreviewFixtureError("Player 0 has no view of the game");
  }
  return {
    playerView: view.playerView,
    validActions: view.validActions,
    playableCardIds: new Set(view.playableCardIds),
    ruleset: view.screen.tag === "game_table" ? view.screen.ruleset : null,
    summary,
  };
}

/** Builds PlayingScreen props for one scenario, seen by player 0. */
export async function buildPreviewFixture(request: PreviewRequest): Promise<PreviewFixture> {
  const ruleset = await loadPreviewRuleset(request.ruleset);
  const players = seatCount(ruleset, request.players);
  const seed = request.seed ?? DEFAULT_PREVIEW_SEED;
  const slug = ruleset.meta.slug;

  if (request.scenario === "start") {
    const state = startGame(ruleset, players, seed);
    return toFixture(state, `${slug} · ${players} players · seed ${seed} · after the deal`);
  }

  const hasHit = ruleset.phases.some((p) => p.actions.some((a) => a.name === "hit"));
  if (!hasHit) {
    throw new PreviewFixtureError(`${slug} has no "hit" action for scenario ${request.scenario}`);
  }

  const cards = request.cards ?? DEFAULT_HIT_CARDS;
  const found = findHitGame(ruleset, players, seed, cards);
  const held = handSize(found.state, 0);
  const base = `${slug} · ${players} players · seed ${found.seed} · player 0 holds ${held} cards`;

  if (request.scenario === "hit") return toFixture(found.state, base);
  return toFixture(driveToRoundEnd(found.state), `${base} · round end`);
}

// ─── Query Parsing ─────────────────────────────────────────────────

function optionalInt(params: URLSearchParams, name: string): number | undefined {
  const raw = params.get(name);
  if (raw === null || raw === "") return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    throw new PreviewFixtureError(`?${name}= must be an integer, got "${raw}"`);
  }
  return value;
}

function isScenario(value: string): value is PreviewScenario {
  return (PREVIEW_SCENARIOS as readonly string[]).includes(value);
}

/**
 * `?ruleset=blackjack&players=4&scenario=hit&cards=6&seed=1`, or null when
 * no ruleset is given (the page then lists scenarios).
 */
export function parsePreviewQuery(search: string): PreviewRequest | null {
  const params = new URLSearchParams(search);
  const ruleset = params.get("ruleset");
  if (ruleset === null || ruleset === "") return null;

  const scenario = params.get("scenario") ?? "start";
  if (!isScenario(scenario)) {
    throw new PreviewFixtureError(
      `Unknown scenario "${scenario}". Known: ${PREVIEW_SCENARIOS.join(", ")}`,
    );
  }

  return {
    ruleset,
    scenario,
    players: optionalInt(params, "players"),
    cards: optionalInt(params, "cards"),
    seed: optionalInt(params, "seed"),
  };
}
