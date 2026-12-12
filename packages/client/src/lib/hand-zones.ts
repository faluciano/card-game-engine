// ─── Hand Zones ────────────────────────────────────────────────────
// Labels for the zones HandViewer draws. Per-player zones are named
// `<base>:<playerIndex>`, so the formatted base name alone ("Hand")
// cannot tell two opponents apart; the seat's player name is used
// instead.

import type { Player, PlayerId } from "@card-engine/shared";
import { formatZoneName } from "@card-engine/host-core/catalog";

const INDEXED_ZONE = /^(.+):(\d+)$/;

/** The player a per-player zone belongs to, or null for a shared zone. */
export function zoneOwner(name: string, players: readonly Player[]): Player | null {
  const match = name.match(INDEXED_ZONE);
  if (!match) return null;
  return players[Number(match[2])] ?? null;
}

/**
 * "hand:2" → "Jordan"; "split_hand:2" → "Jordan · Split Hand";
 * own "hand:0" → "Your Hand"; "dealer_hand" → "Dealer Hand".
 */
export function zoneLabel(name: string, players: readonly Player[], myPlayerId: PlayerId): string {
  const player = zoneOwner(name, players);
  if (!player) return formatZoneName(name);

  const base = formatZoneName(name);
  const isMine = player.id === myPlayerId;
  if (base === "Hand") return isMine ? "Your Hand" : player.name;
  return isMine ? `Your ${base}` : `${player.name} · ${base}`;
}
