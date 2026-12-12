import { describe, it, expect } from "vitest";
import { describeRelayError, ErrorCodes } from "@couch-kit/client/core";
import { canReconnect, chooseConnectionScreen } from "./connection-view.js";

// ─── chooseConnectionScreen ────────────────────────────────────────

describe("chooseConnectionScreen", () => {
  it("shows a host refusal first, even to a player who had joined", () => {
    expect(chooseConnectionScreen("p1", null, true)).toBe("refused");
    expect(chooseConnectionScreen(null, "Room not found", true)).toBe("refused");
  });

  it("prefers the host's own refusal over couch-kit's generic reason for it", () => {
    // couch-kit closes on a refusal and sets disconnectReason, which
    // describeRelayError turns into generic text; the refusal screen, which
    // carries the host's message, must still win.
    for (const code of [ErrorCodes.JOIN_REJECTED, ErrorCodes.KICKED]) {
      const generic = describeRelayError(code);
      expect(generic).not.toBeNull();
      expect(chooseConnectionScreen(null, generic, true)).toBe("refused");
    }
  });

  it("shows the join error before anything but a refusal", () => {
    expect(chooseConnectionScreen("p1", "Room not found")).toBe("join_error");
  });

  it("shows the connecting screen until the phone has joined", () => {
    expect(chooseConnectionScreen(null, null)).toBe("connecting");
  });

  it("keeps the game on screen once joined, through a transient drop", () => {
    expect(chooseConnectionScreen("p1", null)).toBe("game");
  });
});

// ─── canReconnect ──────────────────────────────────────────────────

describe("canReconnect", () => {
  it("offers a reconnect while disconnected or errored", () => {
    expect(canReconnect("disconnected")).toBe(true);
    expect(canReconnect("error")).toBe(true);
  });

  it("does not offer one while connecting or connected", () => {
    expect(canReconnect("connecting")).toBe(false);
    expect(canReconnect("connected")).toBe(false);
  });
});
