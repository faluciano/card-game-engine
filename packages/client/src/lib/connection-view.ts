// ─── Connection View ───────────────────────────────────────────────
// What the controller shows for a connection state. Kept pure so the
// routing rules are testable without a DOM.

/** couch-kit's `useGameClient` status. */
export type ClientStatus = "connecting" | "connected" | "disconnected" | "error";

/**
 * Which top-level screen the controller shows:
 *
 * - `refused`: the host refused this phone's JOIN (a game in progress, a full
 *   lobby) or removed the player. couch-kit has closed the connection and
 *   stopped retrying; the player can try again later. Ranked above
 *   `join_error`, which couch-kit's generic wording for the same refusal
 *   would otherwise trigger.
 * - `join_error`: the relay refused the room for good (wrong or expired code,
 *   full room); the player has to enter a code again.
 * - `connecting`: this phone has not joined yet, or its identity ended with a
 *   final close (couch-kit clears `playerId` then).
 * - `game`: the player has joined. A transient drop keeps `playerId`, so the
 *   game stays on screen while the client reconnects, with an indicator,
 *   instead of being torn down (and any open picker or selection lost) on
 *   every blip.
 */
export type ConnectionScreen = "refused" | "join_error" | "connecting" | "game";

export function chooseConnectionScreen(
  playerId: string | null,
  joinError: string | null,
  refused = false,
): ConnectionScreen {
  // First: the refusal carries the host's own reason, while `joinError` for
  // the same close is couch-kit's generic text.
  if (refused) return "refused";
  if (joinError) return "join_error";
  if (!playerId) return "connecting";
  return "game";
}

/**
 * Whether to offer a manual reconnect. couch-kit retries a dropped
 * connection with backoff but gives up after its retry budget, and does not
 * say when it has; a "Reconnect" control while disconnected is the way out.
 * Pressing it mid-backoff only retries sooner.
 */
export function canReconnect(status: ClientStatus): boolean {
  return status === "disconnected" || status === "error";
}
