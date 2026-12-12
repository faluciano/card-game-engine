// ─── Host Refusal ──────────────────────────────────────────────────
// The host said this phone may not play: it refused the JOIN (the game's
// `canJoin` — a game in progress, a full lobby) or removed the player
// (`kickPlayer`). couch-kit treats both as final — it closes the connection,
// stops reconnecting and sets `disconnectReason` — but its
// `describeRelayError` text is generic. The host's own reason ("A game is
// already in progress…") only arrives with the error passed to `onError`, so
// the controller keeps it from there. Kept pure so the mapping is testable
// without a DOM.

import { ErrorCodes } from "@couch-kit/client/core";

/** Why the host will not seat this phone, worded for the player. */
export interface HostRefusal {
  readonly kind: "join_rejected" | "kicked";
  readonly title: string;
  readonly message: string;
}

const KICKED_FALLBACK = "The host removed you from this game.";
const REJECTED_FALLBACK = "The host isn't letting new players in right now.";

/**
 * Maps a host error to a refusal, or `null` for any other error (a refused
 * action, a full room, …), which the existing paths already handle.
 *
 * @param error - The `HostError` couch-kit passed to `onError`.
 */
export function toHostRefusal(error: {
  readonly code: string;
  readonly message?: string;
}): HostRefusal | null {
  const message = error.message?.trim() ?? "";
  switch (error.code) {
    case ErrorCodes.JOIN_REJECTED:
      return {
        kind: "join_rejected",
        title: "Can't join yet",
        message: message || REJECTED_FALLBACK,
      };
    case ErrorCodes.KICKED:
      return {
        kind: "kicked",
        title: "Removed from the game",
        message: message || KICKED_FALLBACK,
      };
    default:
      return null;
  }
}
