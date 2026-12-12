import { describe, it, expect } from "vitest";
import type { Player, PlayerId } from "@card-engine/shared";
import { zoneLabel, zoneOwner } from "./hand-zones.js";

// ─── Fixtures ──────────────────────────────────────────────────────

const player = (id: string, name: string): Player =>
  ({ id: id as PlayerId, name, role: "player", connected: true }) as Player;

const players = [player("p0", "Felix"), player("p1", "Maria"), player("p2", "Jordan")];
const me = "p0" as PlayerId;

// ─── zoneOwner ─────────────────────────────────────────────────────

describe("zoneOwner", () => {
  it("finds the player a per-player zone belongs to", () => {
    expect(zoneOwner("hand:1", players)?.name).toBe("Maria");
  });

  it("is null for a shared zone or an empty seat", () => {
    expect(zoneOwner("dealer_hand", players)).toBeNull();
    expect(zoneOwner("hand:7", players)).toBeNull();
  });
});

// ─── zoneLabel ─────────────────────────────────────────────────────

describe("zoneLabel", () => {
  it("names another seat's hand after its player", () => {
    expect(zoneLabel("hand:1", players, me)).toBe("Maria");
  });

  it("calls the viewer's own hand Your Hand", () => {
    expect(zoneLabel("hand:0", players, me)).toBe("Your Hand");
  });

  it("names the owner of other per-player zones", () => {
    expect(zoneLabel("split_hand:2", players, me)).toBe("Jordan · Split Hand");
    expect(zoneLabel("deck:0", players, me)).toBe("Your Deck");
  });

  it("formats shared zones by name", () => {
    expect(zoneLabel("dealer_hand", players, me)).toBe("Dealer Hand");
  });

  it("falls back to the zone name when the seat has no player", () => {
    expect(zoneLabel("hand:7", players, me)).toBe("Hand");
  });
});
