// ─── Controller Transport ──────────────────────────────────────────
// One controller build serves two hosts. Opened from the TV's QR code it is
// served by the TV itself over the local network and talks to the TV's
// WebSocket server; opened with a room code (`?room=CODE`, or typed in) it
// goes through the relay to the browser display. couch-kit's
// createAutoTransport makes that choice from the page URL.

import {
  createAutoTransport,
  createRelayTransport,
  type AutoTransport,
  type LocationLike,
} from "@couch-kit/client";

/** Inputs to {@link chooseControllerTransport}. */
export interface ControllerTransportOptions {
  /** Relay for room codes, from build config — never from the page URL. */
  readonly relayUrl: string;
  /** The room code, or null when none was given. */
  readonly roomId: string | null;
  /** Page location to decide from; defaults to `window.location`. */
  readonly location?: (LocationLike & { search?: string }) | null;
}

/**
 * Picks how this controller reaches its host:
 *
 * - `relay`: a room code was given — join the browser display's room.
 * - `lan`: no code, and the page was served by a TV on the local network —
 *   connect to that TV's game server (HTTP port + 2).
 * - `none`: neither — ask for a room code.
 *
 * The relay transport also logs a frame the relay dropped while keeping the
 * session (too large, malformed); the move it carried then times out as
 * failed and shows a toast.
 */
export function chooseControllerTransport(options: ControllerTransportOptions): AutoTransport {
  const auto = createAutoTransport({
    relayUrl: options.relayUrl,
    roomId: options.roomId,
    ...(options.location !== undefined ? { location: options.location } : {}),
  });
  if (auto.kind !== "relay") return auto;

  return {
    ...auto,
    createTransport: createRelayTransport({
      url: auto.relayUrl,
      roomId: auto.roomId,
      onRelayError: (code, message) => console.warn(`[relay] ${code}: ${message}`),
    }),
  };
}
