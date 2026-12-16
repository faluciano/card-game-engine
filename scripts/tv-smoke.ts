#!/usr/bin/env bun
// ─── TV Smoke Test ─────────────────────────────────────────────────
// Checks a running TV host from another machine on the LAN, with no
// phone: the controller page and its assets load, and headless players
// can join, ping, receive state and rejoin over the WebSocket.
//
// The Card Game Engine app must be open on the TV. Run it while the TV
// shows the lobby: mid-game the host refuses new players, which this
// reports as a failed join.
//
// Usage: bun run scripts/tv-smoke.ts <tv-address> [--players 4]
//          [--http-port 8080] [--ws-port 8082]
//
// Side effect: the players it adds ("smoke-1" ...) stay in the lobby as
// disconnected until the host drops them (5 minutes) or the app restarts.

import { connect } from "node:net";

// ─── Arguments ─────────────────────────────────────────────────────

const args = process.argv.slice(2);
const address = args.find((arg) => !arg.startsWith("--"));

function numberOption(name: string, fallback: number): number {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  const value = Number(args[index + 1]);
  if (!Number.isInteger(value) || value <= 0) {
    console.error(`${name} needs a positive whole number`);
    process.exit(2);
  }
  return value;
}

if (!address) {
  console.error("Usage: bun run scripts/tv-smoke.ts <tv-address> [--players 4]");
  process.exit(2);
}

const playerCount = numberOption("--players", 4);
const httpPort = numberOption("--http-port", 8080);
const wsPort = numberOption("--ws-port", 8082);
const httpBase = `http://${address}:${httpPort}`;
const wsUrl = `ws://${address}:${wsPort}/ws`;
const TIMEOUT_MS = 8000;

// ─── Reporting ─────────────────────────────────────────────────────

let failures = 0;

function pass(name: string, detail = ""): void {
  console.log(`  PASS  ${name}${detail ? `  (${detail})` : ""}`);
}

function fail(name: string, detail: string): void {
  failures++;
  console.log(`  FAIL  ${name}  (${detail})`);
}

async function check(name: string, run: () => Promise<string | undefined>): Promise<void> {
  try {
    pass(name, await run());
  } catch (error) {
    fail(name, error instanceof Error ? error.message : String(error));
  }
}

function expect(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// ─── HTTP ──────────────────────────────────────────────────────────

/** Sends a request line exactly as written; `fetch` would tidy the path first. */
function rawStatus(target: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host: address, port: httpPort });
    let received = "";
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("no response"));
    }, TIMEOUT_MS);
    socket.on("connect", () => {
      socket.write(`GET ${target} HTTP/1.1\r\nHost: ${address}\r\nConnection: close\r\n\r\n`);
    });
    socket.on("data", (chunk) => {
      received += chunk.toString("latin1");
    });
    socket.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    socket.on("close", () => {
      clearTimeout(timer);
      const status = Number(received.split(" ")[1]);
      if (Number.isInteger(status)) resolve(status);
      else reject(new Error("no status line"));
    });
  });
}

async function get(path: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${httpBase}${path}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
}

async function checkStaticFiles(): Promise<void> {
  console.log(`Controller page  ${httpBase}`);
  let assets: string[] = [];

  await check("index.html loads", async () => {
    const response = await get("/index.html");
    expect(response.status === 200, `status ${response.status}`);
    const type = response.headers.get("content-type") ?? "";
    expect(type.startsWith("text/html"), `content-type ${type}`);
    const html = await response.text();
    expect(html.includes("<"), "empty page");
    assets = [...html.matchAll(/(?:src|href)="([^"#?]+\.(?:js|css))"/g)]
      .map((match) => match[1] ?? "")
      .filter((path) => !path.startsWith("http"))
      .map((path) => `/${path.replace(/^\.?\//, "")}`);
    return `${html.length} bytes, ${assets.length} scripts and stylesheets`;
  });

  await check("scripts and stylesheets load with the right type", async () => {
    expect(assets.length > 0, "index.html references none");
    for (const asset of assets) {
      const response = await get(asset);
      expect(response.status === 200, `${asset}: status ${response.status}`);
      const type = response.headers.get("content-type") ?? "";
      const wanted = asset.endsWith(".css") ? "text/css" : "javascript";
      expect(type.includes(wanted), `${asset}: content-type ${type}`);
      expect((await response.arrayBuffer()).byteLength > 0, `${asset}: empty`);
    }
    return assets.join(", ");
  });

  await check("byte ranges work (iOS Safari needs them for audio)", async () => {
    const response = await get("/index.html", { Range: "bytes=0-9" });
    expect(response.status === 206, `status ${response.status}`);
    const range = response.headers.get("content-range") ?? "";
    expect(range.startsWith("bytes 0-9/"), `content-range ${range}`);
    expect((await response.arrayBuffer()).byteLength === 10, "wrong length");
    return range;
  });

  await check("a missing file is a 404", async () => {
    const response = await get("/no-such-file.js");
    expect(response.status === 404, `status ${response.status}`);
    return undefined;
  });

  await check("paths cannot climb out of the controller directory", async () => {
    // The controller is served from a directory named `www`. Each of these
    // names index.html by leaving that directory and coming back in, so it
    // can only succeed if the server follows `..` above its root.
    const targets = [
      "/../www/index.html",
      "/%2e%2e/www/index.html",
      "/assets/..%2f..%2fwww/index.html",
    ];
    for (const target of targets) {
      const status = await rawStatus(target);
      expect(status >= 400 && status < 500, `${target}: status ${status}`);
    }
    return undefined;
  });
}

// ─── WebSocket ─────────────────────────────────────────────────────

interface HostMessage {
  readonly type: string;
  readonly payload?: Record<string, unknown>;
}

/** One headless player: a socket plus everything the host has sent it. */
class Player {
  readonly received: HostMessage[] = [];
  private readonly waiters: Array<() => void> = [];
  private closed = false;

  private constructor(
    private readonly socket: WebSocket,
    readonly secret: string,
  ) {
    socket.addEventListener("message", (event) => {
      this.received.push(JSON.parse(String(event.data)) as HostMessage);
      this.wake();
    });
    socket.addEventListener("close", () => {
      this.closed = true;
      this.wake();
    });
  }

  static open(secret: string = crypto.randomUUID()): Promise<Player> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error(`could not connect to ${wsUrl}`));
      }, TIMEOUT_MS);
      const player = new Player(socket, secret);
      socket.addEventListener("open", () => {
        clearTimeout(timer);
        resolve(player);
      });
      socket.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error(`could not connect to ${wsUrl}`));
      });
    });
  }

  private wake(): void {
    for (const waiter of this.waiters.splice(0)) waiter();
  }

  send(message: unknown): void {
    this.socket.send(JSON.stringify(message));
  }

  /** The first message matching `wanted` that arrives from index `from` on. */
  async next(wanted: (message: HostMessage) => boolean, from = 0): Promise<HostMessage> {
    const deadline = Date.now() + TIMEOUT_MS;
    let index = from;
    while (true) {
      for (; index < this.received.length; index++) {
        const message = this.received[index];
        if (message && wanted(message)) return message;
      }
      if (this.closed) throw new Error("the host closed the connection");
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error("no answer from the host");
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, remaining);
        this.waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  /** Sends JOIN and returns the player id from WELCOME or RECONNECTED. */
  async join(name: string, expected: "WELCOME" | "RECONNECTED"): Promise<string> {
    this.send({ type: "JOIN", payload: { name, secret: this.secret } });
    const answer = await this.next((message) =>
      ["WELCOME", "RECONNECTED", "ERROR"].includes(message.type),
    );
    if (answer.type === "ERROR") {
      throw new Error(
        `the host refused the join: ${answer.payload?.code} ${answer.payload?.message ?? ""}`,
      );
    }
    expect(answer.type === expected, `expected ${expected}, got ${answer.type}`);
    const playerId = answer.payload?.playerId;
    expect(typeof playerId === "string" && playerId.length > 0, "no playerId");
    expect(answer.payload?.state !== undefined, "no state");
    return playerId;
  }

  close(): void {
    this.socket.close(1000, "smoke test done");
  }
}

async function checkWebSocket(): Promise<void> {
  console.log(`\nGame connection  ${wsUrl}`);
  const players: Player[] = [];
  const ids: string[] = [];

  await check(`${playerCount} players connect and join`, async () => {
    for (let index = 0; index < playerCount; index++) {
      const player = await Player.open();
      players.push(player);
      ids.push(await player.join(`smoke-${index + 1}`, "WELCOME"));
    }
    expect(new Set(ids).size === playerCount, "duplicate player ids");
    return ids.join(", ");
  });
  const first = players[0];
  if (!first || ids.length < playerCount) return;

  await check("the host answers a ping", async () => {
    const id = crypto.randomUUID();
    const sent = Date.now();
    first.send({ type: "PING", payload: { id, timestamp: sent } });
    await first.next((message) => message.type === "PONG" && message.payload?.id === id);
    return `${Date.now() - sent} ms`;
  });

  if (players.length > 1) {
    await check("players are told when the lobby changes", async () => {
      // Every join after a player's own changes the lobby, so all but the
      // last to join have been sent at least one update by now.
      for (const player of players.slice(0, -1)) {
        const update = await player.next((message) => message.type === "STATE_UPDATE");
        expect(update.payload?.newState !== undefined, "STATE_UPDATE without newState");
      }
      return undefined;
    });
  }

  await check("a dropped player rejoins as the same player", async () => {
    const before = ids[0];
    first.close();
    const again = await Player.open(first.secret);
    players[0] = again;
    const after = await again.join("smoke-1", "RECONNECTED");
    expect(after === before, `player id changed from ${before} to ${after}`);
    return after;
  });

  await check("the host keeps answering after a burst of messages", async () => {
    const player = players[players.length - 1];
    expect(player !== undefined, "no player");
    const from = player.received.length;
    const pings = 20;
    for (let index = 0; index < pings; index++) {
      player.send({ type: "PING", payload: { id: `burst-${index}`, timestamp: Date.now() } });
    }
    await player.next(
      (message) => message.type === "PONG" && message.payload?.id === `burst-${pings - 1}`,
      from,
    );
    const answered = player.received
      .slice(from)
      .filter((message) => message.type === "PONG").length;
    expect(answered === pings, `${answered} of ${pings} pings answered`);
    return `${pings} pings`;
  });

  for (const player of players) player.close();
}

// ─── Run ───────────────────────────────────────────────────────────

await checkStaticFiles();
await checkWebSocket();

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
