import { describe, it, expect } from "vitest";
import type { HostGameState } from "@card-engine/shared";
import { describeJoinedPlayers } from "./joined-players";

function roster(...entries: readonly (readonly [string, boolean])[]): HostGameState["players"] {
  return Object.fromEntries(
    entries.map(([name, connected]) => [name, { id: name, name, isHost: false, connected }]),
  );
}

// ─── describeJoinedPlayers ─────────────────────────────────────────

describe("describeJoinedPlayers", () => {
  it("says no one has joined", () => {
    expect(describeJoinedPlayers({})).toBe("No phones joined yet");
  });

  it("names one, two or three players", () => {
    expect(describeJoinedPlayers(roster(["Alice", true]))).toBe("Alice joined");
    expect(describeJoinedPlayers(roster(["Alice", true], ["Bob", true]))).toBe(
      "Alice and Bob joined",
    );
    expect(describeJoinedPlayers(roster(["Alice", true], ["Bob", true], ["Cara", true]))).toBe(
      "Alice, Bob and Cara joined",
    );
  });

  it("counts the rest beyond three", () => {
    const five = roster(["A", true], ["B", true], ["C", true], ["D", true], ["E", true]);
    expect(describeJoinedPlayers(five)).toBe("A, B, C and 2 more joined");
  });

  it("leaves out disconnected phones", () => {
    expect(describeJoinedPlayers(roster(["Alice", true], ["Gone", false]))).toBe("Alice joined");
    expect(describeJoinedPlayers(roster(["Gone", false]))).toBe("No phones joined yet");
  });
});
