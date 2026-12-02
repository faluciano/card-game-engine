// ─── Hardware Back ─────────────────────────────────────────────────
// What the remote's Back key does on each host screen. The TV app wires
// this to Android's BackHandler; the decision lives here so it is testable
// without React Native.
//
// - Ruleset picker: not handled — the system's Back leaves the app.
// - Lobby: back to the picker.
// - Game table: never ends the game on one press, since that drops every
//   phone's game. Back asks first ("End this game?"); Back again keeps
//   playing. Once the game is over (results showing), Back returns to
//   the menu like the overlay's own button.

/** The outcome of a Back press on the game table. */
export type TableBackOutcome = "back_to_menu" | "ask_to_end" | "keep_playing";

export interface TableBackState {
  /** The results overlay (round end / game over) is showing. */
  readonly isShowingResults: boolean;
  /** The "End this game?" prompt is open. */
  readonly isAskingToEnd: boolean;
}

export function resolveTableBack(state: TableBackState): TableBackOutcome {
  if (state.isAskingToEnd) return "keep_playing";
  if (state.isShowingResults) return "back_to_menu";
  return "ask_to_end";
}
