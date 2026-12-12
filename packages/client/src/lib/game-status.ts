// ─── Game Status ───────────────────────────────────────────────────
// Plain-language status line for the game header: whose turn it is and,
// on your own turn, what you can do. Engine phase names ("player_turns")
// are only a fallback for phases where nobody is acting.

import type { PlayerView, ValidAction } from "@card-engine/shared";
import { formatPhaseName } from "@card-engine/host-core/catalog";

export type StatusTone = "mine" | "other" | "table";

export interface GameStatus {
  /** "Your turn", "Maria's turn", "Dealer Turn". */
  readonly title: string;
  /** On your turn, the moves you can make: "Hit, Stand or Double Down". */
  readonly detail: string | null;
  readonly tone: StatusTone;
}

/** "Hit", "Hit or Stand", "Hit, Stand or Double Down". */
export function joinChoices(labels: readonly string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}`;
}

/** Possessive of a player's name: "Maria's", "James'". */
function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

export function describeGameStatus(
  view: PlayerView,
  validActions: readonly ValidAction[],
): GameStatus {
  if (view.isMyTurn) {
    const labels = validActions.filter((a) => a.enabled).map((a) => a.label);
    return {
      // Everyone acts at once in an all-players phase, so it is not a "turn".
      title: view.activePlayerId === view.myPlayerId ? "Your turn" : "Your move",
      detail: labels.length > 0 ? joinChoices(labels) : null,
      tone: "mine",
    };
  }

  const active = view.players.find((p) => p.id === view.activePlayerId);
  if (active) {
    return { title: `${possessive(active.name)} turn`, detail: null, tone: "other" };
  }

  return { title: formatPhaseName(view.currentPhase), detail: null, tone: "table" };
}

/**
 * Whether a score is worth showing yet. Games like Blackjack only score at
 * the end of a round, and a "Score 0" in the header until then is noise.
 */
export function hasAnyScore(view: PlayerView): boolean {
  return view.players.some((p) => (view.scores[p.id] ?? 0) !== 0);
}
