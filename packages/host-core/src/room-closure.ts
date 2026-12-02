// ─── Room Closure ──────────────────────────────────────────────────
// What the browser display tells the room once its relay room is gone.
// The relay display reports a terminal `closed` status for very different
// endings — the relay refused to create a room, it was never reachable,
// another tab took the room over, or the room expired — and each needs a
// different next step from the people in the room.

/** What the display knows about how its room ended. */
export interface RoomClosureFacts {
  /** The room was created (status reached `open`) at some point. */
  readonly wasOpen: boolean;
  /** The relay's error code (`RelayError.code`) from the last reported error, if any. */
  readonly errorCode: string | null;
  /** The last reported error's message, if any. */
  readonly errorMessage: string | null;
}

/**
 * couch-kit's close code for a display replaced by another connection with
 * the same room token (`RELAY_CLOSE_HOST_REPLACED` in @couch-kit/client).
 * The display reports it only inside the error message:
 * "Relay connection closed (code 4002)".
 */
const HOST_REPLACED_CLOSE = "(code 4002)";

export function describeRoomClosure(facts: RoomClosureFacts): string {
  if (!facts.wasOpen) {
    if (facts.errorCode !== null) {
      return `The game server would not open a room (${facts.errorCode}). Try again in a moment.`;
    }
    return "Couldn't reach the game server. Check this device's internet connection, then try again.";
  }
  if (facts.errorMessage?.includes(HOST_REPLACED_CLOSE)) {
    return "This room was opened on another screen, so phones are playing there now. Start a new room to play here.";
  }
  return "This room has closed, so phones can't reach it any more. Start a new room and have everyone join again.";
}
