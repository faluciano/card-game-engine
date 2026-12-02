// ─── Host Runtime Config ───────────────────────────────────────────
// The CouchKit options every host of this game must run with: the TV app
// (`GameHostProvider`) and the browser display (`RelayDisplayHost`). Kept
// in one place because a host that forgets `project` broadcasts the whole
// engine state — every hand — to every phone.

import type { HostGameState } from "./host-state";
import { createHostClientView } from "./client-view";
import { authorizeHostAction } from "./host-action-guard";
import { createHostInitialState, hostReducer } from "./host-reducer";

/** The game-defining part of a CouchKit host config. */
export interface HostRuntimeConfig {
  readonly reducer: typeof hostReducer;
  readonly initialState: HostGameState;
  readonly authorizeAction: typeof authorizeHostAction;
  readonly project: typeof createHostClientView;
}

/**
 * Builds the options to spread into a CouchKit host config.
 *
 * - `authorizeAction`: phones may only play their own cards and manage the
 *   library; a refusal's reason goes back to the phone that sent it.
 * - `project`: each phone receives only its own hand and the moves it may
 *   make, never the full engine state.
 */
export function createHostRuntimeConfig(): HostRuntimeConfig {
  return {
    reducer: hostReducer,
    initialState: createHostInitialState(),
    authorizeAction: authorizeHostAction,
    project: createHostClientView,
  };
}
