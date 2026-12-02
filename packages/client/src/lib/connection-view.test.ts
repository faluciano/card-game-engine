import { describe, it, expect } from "vitest";
import { canReconnect, chooseConnectionScreen } from "./connection-view.js";

// ─── chooseConnectionScreen ────────────────────────────────────────

describe("chooseConnectionScreen", () => {
  it("shows the join error first, whatever else is true", () => {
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
