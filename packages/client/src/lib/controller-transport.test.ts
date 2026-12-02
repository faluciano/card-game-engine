import { describe, it, expect } from "vitest";
import { chooseControllerTransport } from "./controller-transport.js";

// ─── Fixtures ──────────────────────────────────────────────────────

const RELAY_URL = "wss://relay.example";

/** The controller page as the TV's static server serves it. */
const TV_PAGE = {
  protocol: "http:",
  hostname: "192.168.1.40",
  host: "192.168.1.40:8080",
  port: "8080",
  search: "",
};

/** The controller page as it is hosted on the web. */
const HOSTED_PAGE = {
  protocol: "https:",
  hostname: "cards.example",
  host: "cards.example",
  port: "",
  search: "",
};

// ─── chooseControllerTransport ─────────────────────────────────────

describe("chooseControllerTransport", () => {
  it("connects to the TV's game server when the TV served the page", () => {
    const transport = chooseControllerTransport({
      relayUrl: RELAY_URL,
      roomId: null,
      location: TV_PAGE,
    });

    expect(transport.kind).toBe("lan");
    if (transport.kind === "lan") expect(transport.url).toBe("ws://192.168.1.40:8082/ws");
    expect(transport.createTransport).toBeTypeOf("function");
  });

  it("joins the relay room when a room code is given, even on the TV's page", () => {
    const transport = chooseControllerTransport({
      relayUrl: RELAY_URL,
      roomId: "abcd",
      location: TV_PAGE,
    });

    expect(transport.kind).toBe("relay");
    if (transport.kind === "relay") expect(transport.roomId).toBe("ABCD");
    expect(transport.createTransport).toBeTypeOf("function");
  });

  it("asks for a room code on a hosted page with none", () => {
    const transport = chooseControllerTransport({
      relayUrl: RELAY_URL,
      roomId: null,
      location: HOSTED_PAGE,
    });

    expect(transport).toMatchObject({ kind: "none", reason: "NEEDS_ROOM_CODE" });
  });

  it("keys the connection by room, so a new code reconnects", () => {
    const a = chooseControllerTransport({
      relayUrl: RELAY_URL,
      roomId: "AAAA",
      location: HOSTED_PAGE,
    });
    const b = chooseControllerTransport({
      relayUrl: RELAY_URL,
      roomId: "BBBB",
      location: HOSTED_PAGE,
    });

    expect(a.connectionKey).not.toBe(b.connectionKey);
  });
});
