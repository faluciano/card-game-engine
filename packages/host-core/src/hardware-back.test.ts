import { describe, it, expect } from "vitest";
import { resolveTableBack } from "./hardware-back";

// ─── resolveTableBack ──────────────────────────────────────────────

describe("resolveTableBack", () => {
  it("asks before ending a game in progress", () => {
    expect(resolveTableBack({ isShowingResults: false, isAskingToEnd: false })).toBe("ask_to_end");
  });

  it("closes the prompt and keeps playing on a second Back", () => {
    expect(resolveTableBack({ isShowingResults: false, isAskingToEnd: true })).toBe("keep_playing");
  });

  it("returns to the menu once the results are showing", () => {
    expect(resolveTableBack({ isShowingResults: true, isAskingToEnd: false })).toBe("back_to_menu");
  });
});
