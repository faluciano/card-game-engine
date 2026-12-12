import { describe, it, expect } from "vitest";
import { ErrorCodes } from "@couch-kit/client/core";
import { toHostRefusal } from "./host-refusal.js";

// ─── toHostRefusal ─────────────────────────────────────────────────

describe("toHostRefusal", () => {
  it("passes on the host's reason for refusing the join", () => {
    expect(
      toHostRefusal({
        code: ErrorCodes.JOIN_REJECTED,
        message: "A game is already in progress. Join once this one is over.",
      }),
    ).toEqual({
      kind: "join_rejected",
      title: "Can't join yet",
      message: "A game is already in progress. Join once this one is over.",
    });
  });

  it("explains a kick, with the host's reason when it gave one", () => {
    expect(toHostRefusal({ code: ErrorCodes.KICKED, message: "Too slow" })).toEqual({
      kind: "kicked",
      title: "Removed from the game",
      message: "Too slow",
    });
  });

  it("falls back to its own words when the host sent none", () => {
    expect(toHostRefusal({ code: ErrorCodes.KICKED, message: "  " })?.message).toBe(
      "The host removed you from this game.",
    );
    expect(toHostRefusal({ code: ErrorCodes.JOIN_REJECTED })?.message).toBe(
      "The host isn't letting new players in right now.",
    );
  });

  it("ignores errors that are not a refusal to seat the player", () => {
    expect(
      toHostRefusal({ code: ErrorCodes.FORBIDDEN_ACTION, message: "Not your turn" }),
    ).toBeNull();
    expect(toHostRefusal({ code: ErrorCodes.ROOM_FULL, message: "This game is full" })).toBeNull();
    expect(toHostRefusal({ code: ErrorCodes.JOIN_FAILED, message: "Try again" })).toBeNull();
  });
});
