// ─── Host Runtime Config ───────────────────────────────────────────
// The CouchKit options every host of this game must run with: the TV app
// (`GameHostProvider`) and the browser display (`RelayDisplayHost`). Kept
// in one place because a host that forgets `project` broadcasts the whole
// engine state — every hand — to every phone, and a host that forgets
// `canJoin` seats strangers in the middle of a hand.

import type { HostGameState } from "./host-state";
import { createHostClientView } from "./client-view";
import { authorizeHostAction } from "./host-action-guard";
import { createHostInitialState, hostReducer } from "./host-reducer";

// ─── Join Admission ────────────────────────────────────────────────

/**
 * What CouchKit tells `canJoin` about an incoming JOIN. A structural subset
 * of `@couch-kit/runtime`'s `JoinContext`, so this package needs only
 * `@couch-kit/core`.
 */
export interface HostJoinInfo {
  readonly playerId: string;
  /** The player already has a seat in `state.players` (a dropped phone coming back). */
  readonly isReconnect: boolean;
}

/** `canJoin`'s answer: admit, or refuse with a reason the phone shows. */
export type HostJoinDecision = true | { reject: string };

/** Shown to a phone that tries to join while a game is being played. */
export const JOIN_REJECTED_IN_PROGRESS =
  "A game is already in progress. Join once this one is over.";

/**
 * Decides whether a phone may join the room.
 *
 * - A returning player is always let back in: their seat (and, mid-game,
 *   their hand) is waiting for them.
 * - Nobody new joins while the table is up (`game_table`, including the
 *   finished-round screen): the deal has already been made, and the next
 *   round deals the same players.
 * - In the lobby, nobody new joins once the selected ruleset's
 *   `meta.players.max` connected players are there — the same count the
 *   Start button checks, so a lobby never fills past what can be dealt.
 *
 * While the library is open (`ruleset_picker`) no ruleset caps the room, so
 * CouchKit's own `maxPlayers` is the only limit.
 */
export function canJoinHost(state: HostGameState, info: HostJoinInfo): HostJoinDecision {
  if (info.isReconnect) return true;

  const { screen } = state;
  switch (screen.tag) {
    case "ruleset_picker":
      return true;
    case "game_table":
      return { reject: JOIN_REJECTED_IN_PROGRESS };
    case "lobby": {
      const { max } = screen.ruleset.meta.players;
      const connected = Object.values(state.players).filter((p) => p.connected).length;
      if (connected >= max) {
        return {
          reject: `This lobby is full: ${screen.ruleset.meta.name} allows up to ${max} player${max === 1 ? "" : "s"}.`,
        };
      }
      return true;
    }
  }
}

// ─── Runtime Config ────────────────────────────────────────────────

/** The game-defining part of a CouchKit host config. */
export interface HostRuntimeConfig {
  readonly reducer: typeof hostReducer;
  readonly initialState: HostGameState;
  readonly authorizeAction: typeof authorizeHostAction;
  readonly canJoin: typeof canJoinHost;
  readonly project: typeof createHostClientView;
}

/**
 * Builds the options to spread into a CouchKit host config.
 *
 * - `authorizeAction`: phones may only play their own cards and manage the
 *   library; a refusal's reason goes back to the phone that sent it.
 * - `canJoin`: returning players always get back in; new players are refused
 *   mid-game and once the lobby is full (see {@link canJoinHost}).
 * - `project`: each phone receives only its own hand and the moves it may
 *   make, never the full engine state.
 */
export function createHostRuntimeConfig(): HostRuntimeConfig {
  return {
    reducer: hostReducer,
    initialState: createHostInitialState(),
    authorizeAction: authorizeHostAction,
    canJoin: canJoinHost,
    project: createHostClientView,
  };
}
