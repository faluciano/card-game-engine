// ─── Start Eligibility ─────────────────────────────────────────────
// Who a new game deals in, and whether it can start. One rule for the
// reducer (START_GAME) and the lobby's Start button, so the button is never
// enabled for a start the reducer would refuse.

import type { IPlayer } from "@couch-kit/core";
import type { CardGameRuleset } from "../types/index";

/** Whether a game can start now, and with whom. */
export type StartEligibility =
  | { readonly canStart: true; readonly playerIds: readonly string[] }
  | { readonly canStart: false; readonly reason: string };

/**
 * Decides who is dealt in: the connected players, in join order. CouchKit
 * keeps a dropped phone listed for minutes so it can reconnect; dealing it in
 * would hand a turn to a player who may never come back, so it sits the
 * game out. The count must fit the ruleset's `meta.players` range.
 *
 * @param players - CouchKit's player record (key = player id).
 */
export function getStartEligibility(
  players: Readonly<Record<string, IPlayer>>,
  ruleset: CardGameRuleset,
): StartEligibility {
  const { max } = ruleset.meta.players;
  // A game always needs someone to deal to, whatever the ruleset says.
  const min = Math.max(ruleset.meta.players.min, 1);
  const playerIds = Object.entries(players)
    .filter(([, player]) => player.connected)
    .map(([id]) => id);

  if (playerIds.length < min) {
    const missing = min - playerIds.length;
    return {
      canStart: false,
      reason: `Waiting for ${missing} more player${missing === 1 ? "" : "s"}`,
    };
  }
  if (playerIds.length > max) {
    return {
      canStart: false,
      reason: `Too many players: ${ruleset.meta.name} allows up to ${max}`,
    };
  }
  return { canStart: true, playerIds };
}
