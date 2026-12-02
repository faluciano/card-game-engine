import { describe, it, expect } from "vitest";
import { describeRoomClosure } from "./room-closure";

// ─── describeRoomClosure ───────────────────────────────────────────

describe("describeRoomClosure", () => {
  it("names the relay's refusal when no room was ever opened", () => {
    expect(
      describeRoomClosure({ wasOpen: false, errorCode: "SERVER_BUSY", errorMessage: "busy" }),
    ).toBe("The game server would not open a room (SERVER_BUSY). Try again in a moment.");
  });

  it("points at the network when the relay was never reached", () => {
    expect(
      describeRoomClosure({
        wasOpen: false,
        errorCode: null,
        errorMessage: "Relay connection closed (code 1006)",
      }),
    ).toMatch(/^Couldn't reach the game server/);
  });

  it("explains a room taken over by another screen", () => {
    expect(
      describeRoomClosure({
        wasOpen: true,
        errorCode: null,
        errorMessage: "Relay connection closed (code 4002): replaced",
      }),
    ).toMatch(/^This room was opened on another screen/);
  });

  it("says the room closed when it ended after being open", () => {
    expect(
      describeRoomClosure({
        wasOpen: true,
        errorCode: null,
        errorMessage: "The room expired before the display reconnected",
      }),
    ).toMatch(/^This room has closed/);
  });
});
