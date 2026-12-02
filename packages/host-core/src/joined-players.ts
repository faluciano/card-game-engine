// ─── Joined Players ────────────────────────────────────────────────
// A one-line summary of the phones in the room, for screens that do not
// list players (the game picker). Without it a host on the picker gave no
// sign that anyone had joined.

import type { HostGameState } from "@card-engine/shared";

/** Names shown before the rest are counted. */
const NAMES_SHOWN = 3;

/**
 * "No phones joined yet", "Alice joined", "Alice and Bob joined",
 * "Alice, Bob, Cara and 2 more joined". Counts connected players only: a
 * dropped phone is still listed for a while so it can reconnect.
 */
export function describeJoinedPlayers(players: HostGameState["players"]): string {
  const names = Object.values(players)
    .filter((player) => player.connected)
    .map((player) => player.name);

  if (names.length === 0) return "No phones joined yet";
  if (names.length === 1) return `${names[0]} joined`;
  if (names.length <= NAMES_SHOWN) {
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} joined`;
  }
  return `${names.slice(0, NAMES_SHOWN).join(", ")} and ${names.length - NAMES_SHOWN} more joined`;
}
